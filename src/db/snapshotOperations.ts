import { createEntityId, db, type SceneSnapshot } from './schema';
import { replaceInHtmlPreservingTags } from '../utils/findReplace';
import { computeTextMetrics, stripHtmlToText } from '../utils/textStats';

export async function createSceneSnapshot(
  sceneId: string,
  customTitle?: string
): Promise<SceneSnapshot | null> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) return null;

  const now = Date.now();
  const formattedTime = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(now));

  const snapshot: SceneSnapshot = {
    id: createEntityId(),
    projectId: scene.projectId,
    sceneId: scene.id,
    title: customTitle?.trim() || `Snapshot · ${formattedTime}`,
    contentHtml: scene.contentHtml,
    contentText: scene.contentText,
    wordCount: scene.wordCount,
    createdAt: now,
  };

  await db.snapshots.add(snapshot);
  return snapshot;
}

export async function restoreSceneFromSnapshot(
  snapshotId: string,
  saveCurrentAsBackup = true
): Promise<string | null> {
  const snapshot = await db.snapshots.get(snapshotId);
  if (!snapshot) return null;

  const scene = await db.scenes.get(snapshot.sceneId);
  if (!scene) return null;

  const now = Date.now();

  await db.transaction('rw', [db.snapshots, db.scenes, db.projects], async () => {
    if (saveCurrentAsBackup && scene.contentText !== snapshot.contentText) {
      await db.snapshots.add({
        id: createEntityId(),
        projectId: scene.projectId,
        sceneId: scene.id,
        title: `Before Restore (${new Intl.DateTimeFormat('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(now))})`,
        contentHtml: scene.contentHtml,
        contentText: scene.contentText,
        wordCount: scene.wordCount,
        createdAt: now - 1,
      });
    }

    const metrics = computeTextMetrics(snapshot.contentText);
    await db.scenes.update(scene.id, {
      contentHtml: snapshot.contentHtml,
      contentText: snapshot.contentText,
      wordCount: metrics.wordCount,
      charCount: metrics.charCount,
      updatedAt: now,
    });
    await db.projects.update(scene.projectId, { updatedAt: now });
  });

  return snapshot.contentHtml;
}

export async function deleteSnapshot(snapshotId: string): Promise<void> {
  await db.snapshots.delete(snapshotId);
}

export async function replaceGloballyInProject(
  projectId: string,
  query: string,
  replacement: string,
  matchCase: boolean
): Promise<{ scenesUpdated: number; totalReplacements: number }> {
  if (!query) return { scenesUpdated: 0, totalReplacements: 0 };

  const activeScenes = await db.scenes
    .where('projectId')
    .equals(projectId)
    .filter((s) => !s.isTrashed)
    .toArray();

  const now = Date.now();
  let scenesUpdated = 0;
  let totalReplacements = 0;

  await db.transaction('rw', [db.scenes, db.projects], async () => {
    for (const scene of activeScenes) {
      const res = replaceInHtmlPreservingTags(scene.contentHtml, query, replacement, {
        matchCase,
        replaceAll: true,
      });
      if (res.count > 0) {
        const nextText = stripHtmlToText(res.html);
        const metrics = computeTextMetrics(nextText);
        await db.scenes.update(scene.id, {
          contentHtml: res.html,
          contentText: nextText,
          wordCount: metrics.wordCount,
          charCount: metrics.charCount,
          updatedAt: now,
        });
        scenesUpdated += 1;
        totalReplacements += res.count;
      }
    }
    if (scenesUpdated > 0) {
      await db.projects.update(projectId, { updatedAt: now });
    }
  });

  return { scenesUpdated, totalReplacements };
}
