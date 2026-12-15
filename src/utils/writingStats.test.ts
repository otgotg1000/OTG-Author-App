import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLast7DaysStats,
  calculateWritingStreak,
  computeGoalProgress,
  computeWordDelta,
  filterScenes,
  formatTimerSeconds,
  shiftDateKey,
} from './writingStats';
import type { Scene } from '../db/schema';

test('computeWordDelta counts positive additions without penalizing deletions in wordsAdded', () => {
  assert.deepEqual(computeWordDelta(100, 145), { wordsAdded: 45, netDelta: 45 });
  assert.deepEqual(computeWordDelta(145, 120), { wordsAdded: 0, netDelta: -25 });
  assert.deepEqual(computeWordDelta(0, 12), { wordsAdded: 12, netDelta: 12 });
});

test('calculateWritingStreak counts consecutive active days up to today or yesterday', () => {
  assert.equal(
    calculateWritingStreak(
      [
        { date: '2026-12-13', wordsWritten: 300 },
        { date: '2026-12-14', wordsWritten: 450 },
        { date: '2026-12-15', wordsWritten: 120 },
      ],
      '2026-12-15'
    ),
    3
  );

  // Streak still alive if user wrote yesterday and hasn't written today yet
  assert.equal(
    calculateWritingStreak(
      [
        { date: '2026-12-13', wordsWritten: 200 },
        { date: '2026-12-14', wordsWritten: 500 },
        { date: '2026-12-15', wordsWritten: 0 },
      ],
      '2026-12-15'
    ),
    2
  );

  // Gap breaks streak
  assert.equal(
    calculateWritingStreak(
      [
        { date: '2026-12-11', wordsWritten: 500 },
        { date: '2026-12-15', wordsWritten: 250 },
      ],
      '2026-12-15'
    ),
    1
  );
});

test('computeGoalProgress caps percentage at 100 and calculates remaining words', () => {
  assert.deepEqual(computeGoalProgress(500, 1000), {
    current: 500,
    target: 1000,
    percent: 50,
    remaining: 500,
    isReached: false,
  });
  assert.deepEqual(computeGoalProgress(1300, 1000), {
    current: 1300,
    target: 1000,
    percent: 100,
    remaining: 0,
    isReached: true,
  });
});

test('buildLast7DaysStats returns 7 chronological day bars ending on todayKey', () => {
  const bars = buildLast7DaysStats(
    [
      { date: shiftDateKey('2026-12-15', -2), wordsWritten: 420 },
      { date: '2026-12-15', wordsWritten: 780 },
    ],
    '2026-12-15'
  );
  assert.equal(bars.length, 7);
  assert.equal(bars[0].date, '2026-12-09');
  assert.equal(bars[4].wordsWritten, 420);
  assert.equal(bars[6].date, '2026-12-15');
  assert.equal(bars[6].wordsWritten, 780);
});

test('filterScenes filters by chapter, status, labelColor, and query without trashed scenes', () => {
  const base: Scene = {
    id: 's1',
    projectId: 'p1',
    chapterId: 'c1',
    title: 'Dermaga Tua',
    order: 0,
    contentHtml: '<p>x</p>',
    contentText: 'x',
    synopsis: 'Nadia menemukan peta.',
    authorNotes: '',
    status: 'first_draft',
    labelColor: 'indigo',
    povCharacterId: null,
    povName: 'Nadia',
    wordCount: 10,
    charCount: 50,
    isTrashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
  };

  const list: Scene[] = [
    base,
    { ...base, id: 's2', chapterId: 'c2', title: 'Mercusuar', status: 'revision', labelColor: 'amber', povName: 'Arka' },
    { ...base, id: 's3', isTrashed: true, title: 'Dihapus' },
  ];

  assert.equal(filterScenes(list, {}).length, 2);
  assert.equal(filterScenes(list, { chapterId: 'c2' })[0].id, 's2');
  assert.equal(filterScenes(list, { status: 'first_draft', labelColor: 'indigo' })[0].id, 's1');
  assert.equal(filterScenes(list, { query: 'arka' })[0].id, 's2');
});

test('formatTimerSeconds formats mm:ss cleanly', () => {
  assert.equal(formatTimerSeconds(1500), '25:00');
  assert.equal(formatTimerSeconds(65), '01:05');
  assert.equal(formatTimerSeconds(-5), '00:00');
});
