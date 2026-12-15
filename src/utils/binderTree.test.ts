import test from 'node:test';
import assert from 'node:assert/strict';
import type { Act, Chapter, ResearchNote, Scene } from '../db/schema';
import {
  buildManuscriptTree,
  computeSceneMoveUpdates,
  countProjectWords,
  getTrashCounts,
  reorderOrderedItems,
} from './binderTree';

function makeChapter(id: string, order: number, overrides: Partial<Chapter> = {}): Chapter {
  return {
    id,
    projectId: 'p1',
    actId: null,
    title: `Bab ${id}`,
    order,
    synopsis: '',
    isTrashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makeScene(
  id: string,
  chapterId: string,
  order: number,
  overrides: Partial<Scene> = {}
): Scene {
  return {
    id,
    projectId: 'p1',
    chapterId,
    title: `Adegan ${id}`,
    order,
    contentHtml: '',
    contentText: '',
    synopsis: '',
    authorNotes: '',
    status: 'idea',
    labelColor: 'none',
    povCharacterId: null,
    povName: '',
    wordCount: 100,
    charCount: 500,
    isTrashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

test('reorderOrderedItems reorders items and normalizes indices', () => {
  const items = [makeChapter('c1', 0), makeChapter('c2', 1), makeChapter('c3', 2)];
  const reordered = reorderOrderedItems(items, 'c3', 'c1');
  assert.deepEqual(
    reordered.map((c) => ({ id: c.id, order: c.order })),
    [
      { id: 'c3', order: 0 },
      { id: 'c1', order: 1 },
      { id: 'c2', order: 2 },
    ]
  );
});

test('computeSceneMoveUpdates moves scene within same chapter', () => {
  const scenes = [makeScene('s1', 'c1', 0), makeScene('s2', 'c1', 1), makeScene('s3', 'c1', 2)];
  const updates = computeSceneMoveUpdates(scenes, 's1', 'c1', 2);
  assert.deepEqual(updates, [
    { id: 's2', chapterId: 'c1', order: 0 },
    { id: 's3', chapterId: 'c1', order: 1 },
    { id: 's1', chapterId: 'c1', order: 2 },
  ]);
});

test('computeSceneMoveUpdates moves scene across chapters and normalizes both', () => {
  const scenes = [
    makeScene('s1', 'c1', 0),
    makeScene('s2', 'c1', 1),
    makeScene('s3', 'c2', 0),
  ];
  const updates = computeSceneMoveUpdates(scenes, 's1', 'c2', 0);
  assert.deepEqual(updates, [
    { id: 's2', chapterId: 'c1', order: 0 },
    { id: 's1', chapterId: 'c2', order: 0 },
    { id: 's3', chapterId: 'c2', order: 1 },
  ]);
});

test('buildManuscriptTree groups acts, chapters, scenes and ignores trashed items', () => {
  const acts: Act[] = [
    {
      id: 'a1',
      projectId: 'p1',
      title: 'Bagian I',
      order: 0,
      isTrashed: false,
      trashedAt: null,
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const chapters = [
    makeChapter('c1', 0, { actId: null }),
    makeChapter('c2', 1, { actId: 'a1' }),
    makeChapter('c3', 2, { actId: 'a1', isTrashed: true }),
  ];
  const scenes = [
    makeScene('s1', 'c1', 0, { wordCount: 250 }),
    makeScene('s2', 'c2', 0, { wordCount: 400 }),
    makeScene('s3', 'c2', 1, { wordCount: 999, isTrashed: true }),
  ];

  const tree = buildManuscriptTree(acts, chapters, scenes);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].act, null);
  assert.equal(tree[0].chapters[0].wordCount, 250);
  assert.equal(tree[1].act?.id, 'a1');
  assert.equal(tree[1].chapters.length, 1);
  assert.equal(tree[1].chapters[0].wordCount, 400);
  assert.equal(countProjectWords(chapters, scenes), 650);
});

test('getTrashCounts summarizes trashed entities accurately', () => {
  const notes: ResearchNote[] = [
    {
      id: 'r1',
      projectId: 'p1',
      title: 'Catatan',
      category: 'riset',
      contentHtml: '',
      contentText: '',
      order: 0,
      isTrashed: true,
      trashedAt: 10,
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const counts = getTrashCounts([], [makeChapter('c1', 0, { isTrashed: true })], [], notes);
  assert.equal(counts.chapters, 1);
  assert.equal(counts.researchNotes, 1);
  assert.equal(counts.total, 2);
});
