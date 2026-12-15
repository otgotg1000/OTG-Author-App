import type { Act, Chapter, ResearchNote, Scene } from '../db/schema';

export interface ChapterWithScenes {
  chapter: Chapter;
  scenes: Scene[];
  wordCount: number;
}

export interface ActGroup {
  act: Act | null;
  chapters: ChapterWithScenes[];
}

export interface TrashCounts {
  acts: number;
  chapters: number;
  scenes: number;
  researchNotes: number;
  total: number;
}

/**
 * Reorders an ordered list by moving item at `fromIndex` to `toIndex`,
 * returning updated items with normalized sequential `order` indices.
 */
export function reorderOrderedItems<T extends { id: string; order: number }>(
  items: T[],
  activeId: string,
  overId: string
): T[] {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const oldIndex = sorted.findIndex((item) => item.id === activeId);
  const newIndex = sorted.findIndex((item) => item.id === overId);
  if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
    return sorted;
  }

  const moved = [...sorted];
  const [removed] = moved.splice(oldIndex, 1);
  moved.splice(newIndex, 0, removed);

  return moved.map((item, idx) => ({
    ...item,
    order: idx,
  }));
}

/**
 * Moves a scene within or across chapters, returning only scenes whose
 * `chapterId` or `order` changed.
 */
export function computeSceneMoveUpdates(
  allActiveScenes: Scene[],
  sceneId: string,
  targetChapterId: string,
  targetIndex?: number
): Array<{ id: string; chapterId: string; order: number }> {
  const movingScene = allActiveScenes.find((s) => s.id === sceneId);
  if (!movingScene) return [];

  const sourceChapterId = movingScene.chapterId;

  if (sourceChapterId === targetChapterId) {
    const chapterScenes = allActiveScenes
      .filter((s) => s.chapterId === sourceChapterId)
      .sort((a, b) => a.order - b.order);

    const oldIdx = chapterScenes.findIndex((s) => s.id === sceneId);
    const boundedTarget =
      typeof targetIndex === 'number'
        ? Math.max(0, Math.min(chapterScenes.length - 1, targetIndex))
        : oldIdx;

    if (oldIdx === -1 || oldIdx === boundedTarget) return [];

    const nextList = [...chapterScenes];
    const [removed] = nextList.splice(oldIdx, 1);
    nextList.splice(boundedTarget, 0, removed);

    return nextList
      .map((s, idx) => ({ id: s.id, chapterId: s.chapterId, order: idx }))
      .filter((upd) => {
        const orig = chapterScenes.find((c) => c.id === upd.id);
        return orig && orig.order !== upd.order;
      });
  }

  // Moving across different chapters
  const sourceScenes = allActiveScenes
    .filter((s) => s.chapterId === sourceChapterId && s.id !== sceneId)
    .sort((a, b) => a.order - b.order);

  const targetScenes = allActiveScenes
    .filter((s) => s.chapterId === targetChapterId)
    .sort((a, b) => a.order - b.order);

  const insertAt =
    typeof targetIndex === 'number'
      ? Math.max(0, Math.min(targetScenes.length, targetIndex))
      : targetScenes.length;

  const updatedTarget = [...targetScenes];
  updatedTarget.splice(insertAt, 0, { ...movingScene, chapterId: targetChapterId });

  const updates: Array<{ id: string; chapterId: string; order: number }> = [];

  sourceScenes.forEach((s, idx) => {
    if (s.order !== idx) {
      updates.push({ id: s.id, chapterId: sourceChapterId, order: idx });
    }
  });

  updatedTarget.forEach((s, idx) => {
    const orig = allActiveScenes.find((x) => x.id === s.id);
    if (!orig || orig.chapterId !== targetChapterId || orig.order !== idx) {
      updates.push({ id: s.id, chapterId: targetChapterId, order: idx });
    }
  });

  return updates;
}

/**
 * Builds the hierarchical manuscript tree (Acts -> Chapters -> Scenes)
 * ignoring trashed items. Chapters without a valid Act fall under `act: null`.
 */
export function buildManuscriptTree(
  acts: Act[],
  chapters: Chapter[],
  scenes: Scene[]
): ActGroup[] {
  const activeActs = acts.filter((a) => !a.isTrashed).sort((a, b) => a.order - b.order);
  const activeChapters = chapters
    .filter((c) => !c.isTrashed)
    .sort((a, b) => a.order - b.order);
  const activeScenes = scenes.filter((s) => !s.isTrashed).sort((a, b) => a.order - b.order);

  const scenesByChapter = new Map<string, Scene[]>();
  for (const scene of activeScenes) {
    const arr = scenesByChapter.get(scene.chapterId) ?? [];
    arr.push(scene);
    scenesByChapter.set(scene.chapterId, arr);
  }

  const wrapChapter = (chapter: Chapter): ChapterWithScenes => {
    const chScenes = scenesByChapter.get(chapter.id) ?? [];
    const wordCount = chScenes.reduce((acc, s) => acc + (s.wordCount || 0), 0);
    return { chapter, scenes: chScenes, wordCount };
  };

  const validActIds = new Set(activeActs.map((a) => a.id));
  const standaloneChapters = activeChapters
    .filter((c) => !c.actId || !validActIds.has(c.actId))
    .map(wrapChapter);

  const groups: ActGroup[] = [];
  if (standaloneChapters.length > 0 || activeActs.length === 0) {
    groups.push({ act: null, chapters: standaloneChapters });
  }

  for (const act of activeActs) {
    const actChapters = activeChapters.filter((c) => c.actId === act.id).map(wrapChapter);
    groups.push({ act, chapters: actChapters });
  }

  return groups;
}

export function countProjectWords(chapters: Chapter[], scenes: Scene[]): number {
  const activeChapterIds = new Set(chapters.filter((c) => !c.isTrashed).map((c) => c.id));
  return scenes
    .filter((s) => !s.isTrashed && activeChapterIds.has(s.chapterId))
    .reduce((sum, s) => sum + (s.wordCount || 0), 0);
}

export function getTrashCounts(
  acts: Act[],
  chapters: Chapter[],
  scenes: Scene[],
  researchNotes: ResearchNote[]
): TrashCounts {
  const tActs = acts.filter((a) => a.isTrashed).length;
  const tChapters = chapters.filter((c) => c.isTrashed).length;
  const tScenes = scenes.filter((s) => s.isTrashed).length;
  const tNotes = researchNotes.filter((n) => n.isTrashed).length;
  return {
    acts: tActs,
    chapters: tChapters,
    scenes: tScenes,
    researchNotes: tNotes,
    total: tActs + tChapters + tScenes + tNotes,
  };
}
