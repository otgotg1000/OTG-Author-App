import {
  createEntityId,
  db,
  type Act,
  type Chapter,
  type Character,
  type LabelColorKey,
  type LocationItem,
  type LoreEntry,
  type Project,
  type ResearchNote,
  type Scene,
  type SceneSnapshot,
  type SceneStatus,
  type TimelineEvent,
  type DailyWritingStat,
} from './schema';
import { validateBackupPayload } from './storage';
import { computeSceneMoveUpdates, reorderOrderedItems } from '../utils/binderTree';
import { computeTextMetrics, stripHtmlToText } from '../utils/textStats';

export interface CreateProjectInput {
  title: string;
  author: string;
  genre: string;
  synopsis: string;
  targetWordCount: number;
  dailyWordTarget: number;
  coverColor?: string;
}

export async function createNovelProject(
  input: CreateProjectInput
): Promise<{ project: Project; firstChapter: Chapter; firstScene: Scene }> {
  const now = Date.now();
  const projectId = createEntityId();
  const chapterId = createEntityId();
  const sceneId = createEntityId();

  const project: Project = {
    id: projectId,
    title: input.title.trim(),
    author: input.author.trim() || 'Author',
    genre: input.genre.trim() || 'General Fiction',
    synopsis: input.synopsis.trim(),
    targetWordCount: Math.max(1000, Number(input.targetWordCount) || 50000),
    dailyWordTarget: Math.max(100, Number(input.dailyWordTarget) || 1000),
    coverColor: input.coverColor || '#7F5AF0',
    lastBackupAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const firstChapter: Chapter = {
    id: chapterId,
    projectId,
    actId: null,
    title: 'Chapter 1',
    order: 0,
    synopsis: '',
    isTrashed: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const firstScene: Scene = {
    id: sceneId,
    projectId,
    chapterId,
    title: 'Opening Scene',
    order: 0,
    contentHtml: '<p></p>',
    contentText: '',
    synopsis: '',
    authorNotes: '',
    status: 'idea',
    labelColor: 'none',
    povCharacterId: null,
    povName: '',
    wordCount: 0,
    charCount: 0,
    isTrashed: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', [db.projects, db.chapters, db.scenes], async () => {
    await db.projects.add(project);
    await db.chapters.add(firstChapter);
    await db.scenes.add(firstScene);
  });

  return { project, firstChapter, firstScene };
}

export async function deleteProjectCompletely(projectId: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.projects,
      db.acts,
      db.chapters,
      db.scenes,
      db.researchNotes,
      db.snapshots,
      db.characters,
      db.locations,
      db.timelineEvents,
      db.loreEntries,
      db.writingStats,
    ],
    async () => {
      await Promise.all([
        db.projects.delete(projectId),
        db.acts.where('projectId').equals(projectId).delete(),
        db.chapters.where('projectId').equals(projectId).delete(),
        db.scenes.where('projectId').equals(projectId).delete(),
        db.researchNotes.where('projectId').equals(projectId).delete(),
        db.snapshots.where('projectId').equals(projectId).delete(),
        db.characters.where('projectId').equals(projectId).delete(),
        db.locations.where('projectId').equals(projectId).delete(),
        db.timelineEvents.where('projectId').equals(projectId).delete(),
        db.loreEntries.where('projectId').equals(projectId).delete(),
        db.writingStats.where('projectId').equals(projectId).delete(),
      ]);
    }
  );
}

export async function createAct(projectId: string, title: string): Promise<Act> {
  const now = Date.now();
  const count = await db.acts.where('projectId').equals(projectId).count();
  const act: Act = {
    id: createEntityId(),
    projectId,
    title: title.trim() || `Part ${count + 1}`,
    order: count,
    isTrashed: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.acts.add(act);
  await db.projects.update(projectId, { updatedAt: now });
  return act;
}

export async function createChapter(
  projectId: string,
  title?: string,
  actId: string | null = null
): Promise<{ chapter: Chapter; scene: Scene }> {
  const now = Date.now();
  const activeCount = await db.chapters
    .where('projectId')
    .equals(projectId)
    .filter((c) => !c.isTrashed)
    .count();

  const chapterId = createEntityId();
  const sceneId = createEntityId();

  const chapter: Chapter = {
    id: chapterId,
    projectId,
    actId,
    title: title?.trim() || `Chapter ${activeCount + 1}`,
    order: activeCount,
    synopsis: '',
    isTrashed: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const scene: Scene = {
    id: sceneId,
    projectId,
    chapterId,
    title: 'Scene 1',
    order: 0,
    contentHtml: '<p></p>',
    contentText: '',
    synopsis: '',
    authorNotes: '',
    status: 'idea',
    labelColor: 'none',
    povCharacterId: null,
    povName: '',
    wordCount: 0,
    charCount: 0,
    isTrashed: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', [db.chapters, db.scenes, db.projects], async () => {
    await db.chapters.add(chapter);
    await db.scenes.add(scene);
    await db.projects.update(projectId, { updatedAt: now });
  });

  return { chapter, scene };
}

export async function createScene(
  projectId: string,
  chapterId: string,
  title?: string
): Promise<Scene> {
  const now = Date.now();
  const existing = await db.scenes
    .where('chapterId')
    .equals(chapterId)
    .filter((s) => !s.isTrashed)
    .count();

  const scene: Scene = {
    id: createEntityId(),
    projectId,
    chapterId,
    title: title?.trim() || `Scene ${existing + 1}`,
    order: existing,
    contentHtml: '<p></p>',
    contentText: '',
    synopsis: '',
    authorNotes: '',
    status: 'idea',
    labelColor: 'none',
    povCharacterId: null,
    povName: '',
    wordCount: 0,
    charCount: 0,
    isTrashed: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', [db.scenes, db.projects], async () => {
    await db.scenes.add(scene);
    await db.projects.update(projectId, { updatedAt: now });
  });

  return scene;
}

export async function renameChapter(chapterId: string, title: string): Promise<void> {
  const chapter = await db.chapters.get(chapterId);
  if (!chapter) return;
  const now = Date.now();
  await db.chapters.update(chapterId, { title: title.trim() || chapter.title, updatedAt: now });
  await db.projects.update(chapter.projectId, { updatedAt: now });
}

export async function renameAct(actId: string, title: string): Promise<void> {
  const act = await db.acts.get(actId);
  if (!act) return;
  const now = Date.now();
  await db.acts.update(actId, { title: title.trim() || act.title, updatedAt: now });
  await db.projects.update(act.projectId, { updatedAt: now });
}

export async function updateSceneFields(
  sceneId: string,
  patch: Partial<
    Pick<
      Scene,
      'title' | 'synopsis' | 'authorNotes' | 'status' | 'labelColor' | 'povName' | 'povCharacterId'
    >
  >
): Promise<void> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) return;
  const now = Date.now();
  await db.scenes.update(sceneId, { ...patch, updatedAt: now });
  await db.projects.update(scene.projectId, { updatedAt: now });
}

export async function updateSceneContent(sceneId: string, contentHtml: string): Promise<void> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) return;
  const now = Date.now();
  const contentText = stripHtmlToText(contentHtml);
  const metrics = computeTextMetrics(contentText);
  const previousWordCount = scene.wordCount || 0;
  await db.scenes.update(sceneId, {
    contentHtml,
    contentText,
    wordCount: metrics.wordCount,
    charCount: metrics.charCount,
    updatedAt: now,
  });
  await db.projects.update(scene.projectId, { updatedAt: now });
  const { recordWritingProgress } = await import('./statsOperations');
  await recordWritingProgress(scene.projectId, previousWordCount, metrics.wordCount);
}

export async function reorderChaptersInDb(
  projectId: string,
  activeChapterId: string,
  overChapterId: string
): Promise<void> {
  const chapters = await db.chapters
    .where('projectId')
    .equals(projectId)
    .filter((c) => !c.isTrashed)
    .toArray();
  const reordered = reorderOrderedItems(chapters, activeChapterId, overChapterId);
  const now = Date.now();
  await db.transaction('rw', [db.chapters, db.projects], async () => {
    await Promise.all(
      reordered.map((ch) => db.chapters.update(ch.id, { order: ch.order, updatedAt: now }))
    );
    await db.projects.update(projectId, { updatedAt: now });
  });
}

export async function moveSceneInDb(
  projectId: string,
  sceneId: string,
  targetChapterId: string,
  targetIndex?: number
): Promise<void> {
  const scenes = await db.scenes
    .where('projectId')
    .equals(projectId)
    .filter((s) => !s.isTrashed)
    .toArray();
  const updates = computeSceneMoveUpdates(scenes, sceneId, targetChapterId, targetIndex);
  if (updates.length === 0) return;

  const now = Date.now();
  await db.transaction('rw', [db.scenes, db.projects], async () => {
    await Promise.all(
      updates.map((u) =>
        db.scenes.update(u.id, { chapterId: u.chapterId, order: u.order, updatedAt: now })
      )
    );
    await db.projects.update(projectId, { updatedAt: now });
  });
}

// Soft-delete & Restore (Trash)
export async function trashScene(sceneId: string): Promise<void> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) return;
  const now = Date.now();
  await db.scenes.update(sceneId, { isTrashed: true, trashedAt: now, updatedAt: now });
  await db.projects.update(scene.projectId, { updatedAt: now });
}

export async function restoreScene(sceneId: string): Promise<void> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) return;
  const now = Date.now();
  await db.transaction('rw', [db.scenes, db.chapters, db.projects], async () => {
    const parentChapter = await db.chapters.get(scene.chapterId);
    if (parentChapter && parentChapter.isTrashed) {
      await db.chapters.update(parentChapter.id, {
        isTrashed: false,
        trashedAt: null,
        updatedAt: now,
      });
    }
    await db.scenes.update(sceneId, { isTrashed: false, trashedAt: null, updatedAt: now });
    await db.projects.update(scene.projectId, { updatedAt: now });
  });
}

export async function trashChapter(chapterId: string): Promise<void> {
  const chapter = await db.chapters.get(chapterId);
  if (!chapter) return;
  const now = Date.now();
  await db.transaction('rw', [db.chapters, db.scenes, db.projects], async () => {
    await db.chapters.update(chapterId, { isTrashed: true, trashedAt: now, updatedAt: now });
    const childScenes = await db.scenes.where('chapterId').equals(chapterId).toArray();
    await Promise.all(
      childScenes.map((s) =>
        db.scenes.update(s.id, { isTrashed: true, trashedAt: now, updatedAt: now })
      )
    );
    await db.projects.update(chapter.projectId, { updatedAt: now });
  });
}

export async function restoreChapter(chapterId: string): Promise<void> {
  const chapter = await db.chapters.get(chapterId);
  if (!chapter) return;
  const now = Date.now();
  await db.transaction('rw', [db.chapters, db.scenes, db.projects], async () => {
    await db.chapters.update(chapterId, { isTrashed: false, trashedAt: null, updatedAt: now });
    const childScenes = await db.scenes.where('chapterId').equals(chapterId).toArray();
    await Promise.all(
      childScenes.map((s) =>
        db.scenes.update(s.id, { isTrashed: false, trashedAt: null, updatedAt: now })
      )
    );
    await db.projects.update(chapter.projectId, { updatedAt: now });
  });
}

export async function trashAct(actId: string): Promise<void> {
  const act = await db.acts.get(actId);
  if (!act) return;
  const now = Date.now();
  await db.transaction('rw', [db.acts, db.chapters, db.projects], async () => {
    await db.acts.update(actId, { isTrashed: true, trashedAt: now, updatedAt: now });
    const chapters = await db.chapters.where('actId').equals(actId).toArray();
    await Promise.all(
      chapters.map((c) => db.chapters.update(c.id, { actId: null, updatedAt: now }))
    );
    await db.projects.update(act.projectId, { updatedAt: now });
  });
}

export async function restoreAct(actId: string): Promise<void> {
  const act = await db.acts.get(actId);
  if (!act) return;
  const now = Date.now();
  await db.acts.update(actId, { isTrashed: false, trashedAt: null, updatedAt: now });
  await db.projects.update(act.projectId, { updatedAt: now });
}

export async function createResearchNote(
  projectId: string,
  title: string,
  category: ResearchNote['category'] = 'riset'
): Promise<ResearchNote> {
  const now = Date.now();
  const count = await db.researchNotes.where('projectId').equals(projectId).count();
  const note: ResearchNote = {
    id: createEntityId(),
    projectId,
    title: title.trim() || `Research Note ${count + 1}`,
    category,
    contentHtml: '<p></p>',
    contentText: '',
    order: count,
    isTrashed: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.researchNotes.add(note);
  await db.projects.update(projectId, { updatedAt: now });
  return note;
}

export async function updateResearchNote(
  noteId: string,
  patch: Partial<Pick<ResearchNote, 'title' | 'category' | 'contentHtml'>>
): Promise<void> {
  const note = await db.researchNotes.get(noteId);
  if (!note) return;
  const now = Date.now();
  const nextHtml = patch.contentHtml ?? note.contentHtml;
  const nextText = patch.contentHtml !== undefined ? stripHtmlToText(nextHtml) : note.contentText;
  await db.researchNotes.update(noteId, {
    ...patch,
    contentText: nextText,
    updatedAt: now,
  });
  await db.projects.update(note.projectId, { updatedAt: now });
}

export async function trashResearchNote(noteId: string): Promise<void> {
  const note = await db.researchNotes.get(noteId);
  if (!note) return;
  const now = Date.now();
  await db.researchNotes.update(noteId, { isTrashed: true, trashedAt: now, updatedAt: now });
  await db.projects.update(note.projectId, { updatedAt: now });
}

export async function restoreResearchNote(noteId: string): Promise<void> {
  const note = await db.researchNotes.get(noteId);
  if (!note) return;
  const now = Date.now();
  await db.researchNotes.update(noteId, { isTrashed: false, trashedAt: null, updatedAt: now });
  await db.projects.update(note.projectId, { updatedAt: now });
}

export async function emptyProjectTrash(projectId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.acts, db.chapters, db.scenes, db.researchNotes, db.snapshots],
    async () => {
      const trashedScenes = await db.scenes
        .where('projectId')
        .equals(projectId)
        .filter((s) => s.isTrashed)
        .toArray();
      await Promise.all(
        trashedScenes.map((s) => db.snapshots.where('sceneId').equals(s.id).delete())
      );
      await db.scenes
        .where('projectId')
        .equals(projectId)
        .filter((s) => s.isTrashed)
        .delete();
      await db.chapters
        .where('projectId')
        .equals(projectId)
        .filter((c) => c.isTrashed)
        .delete();
      await db.acts
        .where('projectId')
        .equals(projectId)
        .filter((a) => a.isTrashed)
        .delete();
      await db.researchNotes
        .where('projectId')
        .equals(projectId)
        .filter((n) => n.isTrashed)
        .delete();
    }
  );
}

export async function permanentlyDeleteTrashedItem(
  kind: 'act' | 'chapter' | 'scene' | 'research',
  id: string
): Promise<void> {
  if (kind === 'scene') {
    await db.transaction('rw', [db.scenes, db.snapshots], async () => {
      await db.snapshots.where('sceneId').equals(id).delete();
      await db.scenes.delete(id);
    });
  } else if (kind === 'chapter') {
    await db.transaction('rw', [db.chapters, db.scenes, db.snapshots], async () => {
      const scenes = await db.scenes.where('chapterId').equals(id).toArray();
      await Promise.all(scenes.map((s) => db.snapshots.where('sceneId').equals(s.id).delete()));
      await db.scenes.where('chapterId').equals(id).delete();
      await db.chapters.delete(id);
    });
  } else if (kind === 'act') {
    await db.acts.delete(id);
  } else if (kind === 'research') {
    await db.researchNotes.delete(id);
  }
}

export async function importJsonBackupProject(rawText: string): Promise<Project> {
  const parsed: unknown = JSON.parse(rawText);
  if (!validateBackupPayload(parsed)) {
    throw new Error('Unrecognized JSON backup format for OTG Author App.');
  }

  const data = parsed.data as {
    project?: Project;
    acts?: Act[];
    chapters?: Chapter[];
    scenes?: Scene[];
    researchNotes?: ResearchNote[];
    snapshots?: SceneSnapshot[];
    characters?: Character[];
    locations?: LocationItem[];
    timelineEvents?: TimelineEvent[];
    loreEntries?: LoreEntry[];
    writingStats?: DailyWritingStat[];
  };

  if (!data.project || !data.project.title) {
    throw new Error('Project data inside the backup file is incomplete.');
  }

  const now = Date.now();
  const newProjectId = createEntityId();
  const actMap = new Map<string, string>();
  const chapterMap = new Map<string, string>();
  const sceneMap = new Map<string, string>();
  const characterMap = new Map<string, string>();

  const clonedProject: Project = {
    ...data.project,
    id: newProjectId,
    title: `${data.project.title} (Imported)`,
    createdAt: now,
    updatedAt: now,
  };

  const clonedActs: Act[] = (data.acts ?? []).map((a) => {
    const id = createEntityId();
    actMap.set(a.id, id);
    return { ...a, id, projectId: newProjectId };
  });

  const clonedChapters: Chapter[] = (data.chapters ?? []).map((c) => {
    const id = createEntityId();
    chapterMap.set(c.id, id);
    return {
      ...c,
      id,
      projectId: newProjectId,
      actId: c.actId ? (actMap.get(c.actId) ?? null) : null,
    };
  });

  const clonedCharacters: Character[] = (data.characters ?? []).map((ch) => {
    const id = createEntityId();
    characterMap.set(ch.id, id);
    return { ...ch, id, projectId: newProjectId };
  });

  const clonedScenes: Scene[] = (data.scenes ?? []).map((s) => {
    const id = createEntityId();
    sceneMap.set(s.id, id);
    return {
      ...s,
      id,
      projectId: newProjectId,
      chapterId: chapterMap.get(s.chapterId) ?? clonedChapters[0]?.id ?? '',
      povCharacterId: s.povCharacterId ? (characterMap.get(s.povCharacterId) ?? null) : null,
    };
  });

  const clonedNotes: ResearchNote[] = (data.researchNotes ?? []).map((n) => ({
    ...n,
    id: createEntityId(),
    projectId: newProjectId,
  }));

  const clonedSnapshots: SceneSnapshot[] = (data.snapshots ?? [])
    .filter((sn) => sceneMap.has(sn.sceneId))
    .map((sn) => ({
      ...sn,
      id: createEntityId(),
      projectId: newProjectId,
      sceneId: sceneMap.get(sn.sceneId)!,
    }));

  const clonedLocations: LocationItem[] = (data.locations ?? []).map((l) => ({
    ...l,
    id: createEntityId(),
    projectId: newProjectId,
  }));

  const clonedTimeline: TimelineEvent[] = (data.timelineEvents ?? []).map((t) => ({
    ...t,
    id: createEntityId(),
    projectId: newProjectId,
    linkedSceneId: t.linkedSceneId ? (sceneMap.get(t.linkedSceneId) ?? null) : null,
  }));

  const clonedLore: LoreEntry[] = (data.loreEntries ?? []).map((l) => ({
    ...l,
    id: createEntityId(),
    projectId: newProjectId,
  }));

  const clonedStats: DailyWritingStat[] = (data.writingStats ?? []).map((st) => ({
    ...st,
    id: `${newProjectId}_${st.date}`,
    projectId: newProjectId,
  }));

  await db.transaction(
    'rw',
    [
      db.projects,
      db.acts,
      db.chapters,
      db.scenes,
      db.researchNotes,
      db.snapshots,
      db.characters,
      db.locations,
      db.timelineEvents,
      db.loreEntries,
      db.writingStats,
    ],
    async () => {
      await db.projects.add(clonedProject);
      if (clonedActs.length) await db.acts.bulkAdd(clonedActs);
      if (clonedChapters.length) await db.chapters.bulkAdd(clonedChapters);
      if (clonedScenes.length) await db.scenes.bulkAdd(clonedScenes);
      if (clonedNotes.length) await db.researchNotes.bulkAdd(clonedNotes);
      if (clonedSnapshots.length) await db.snapshots.bulkAdd(clonedSnapshots);
      if (clonedCharacters.length) await db.characters.bulkAdd(clonedCharacters);
      if (clonedLocations.length) await db.locations.bulkAdd(clonedLocations);
      if (clonedTimeline.length) await db.timelineEvents.bulkAdd(clonedTimeline);
      if (clonedLore.length) await db.loreEntries.bulkAdd(clonedLore);
      if (clonedStats.length) await db.writingStats.bulkAdd(clonedStats);
    }
  );

  return clonedProject;
}

export const SCENE_STATUS_LABELS: Record<SceneStatus, string> = {
  idea: 'Idea',
  first_draft: 'First Draft',
  revision: 'Revision',
  final: 'Final',
};

export const LABEL_COLOR_HEX: Record<LabelColorKey, string> = {
  none: 'transparent',
  indigo: '#7F5AF0',
  amber: '#E5A93C',
  emerald: '#38B27A',
  rose: '#E06C75',
  sky: '#4EA8DE',
  slate: '#848A9E',
};

export const LABEL_COLOR_NAMES: Record<LabelColorKey, string> = {
  none: 'No Label',
  indigo: 'Indigo',
  amber: 'Amber',
  emerald: 'Emerald',
  rose: 'Rose',
  sky: 'Sky Blue',
  slate: 'Slate',
};
