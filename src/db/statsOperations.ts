import { db } from './schema';
import { computeWordDelta, formatLocalDateKey } from '../utils/writingStats';

export async function recordWritingProgress(
  projectId: string,
  previousWordCount: number,
  nextWordCount: number
): Promise<void> {
  const { wordsAdded, netDelta } = computeWordDelta(previousWordCount, nextWordCount);
  if (wordsAdded === 0 && netDelta === 0) return;

  const dateKey = formatLocalDateKey();
  const statId = `${projectId}_${dateKey}`;
  const now = Date.now();

  await db.transaction('rw', db.writingStats, async () => {
    const existing = await db.writingStats.get(statId);
    if (existing) {
      await db.writingStats.update(statId, {
        wordsWritten: Math.max(0, existing.wordsWritten + wordsAdded),
        netWordsDelta: existing.netWordsDelta + netDelta,
        updatedAt: now,
      });
    } else {
      await db.writingStats.add({
        id: statId,
        projectId,
        date: dateKey,
        wordsWritten: wordsAdded,
        netWordsDelta: netDelta,
        sessionMinutes: 0,
        updatedAt: now,
      });
    }
  });
}

export async function recordFocusMinutes(projectId: string, minutes: number): Promise<void> {
  if (minutes <= 0) return;
  const dateKey = formatLocalDateKey();
  const statId = `${projectId}_${dateKey}`;
  const now = Date.now();

  await db.transaction('rw', db.writingStats, async () => {
    const existing = await db.writingStats.get(statId);
    if (existing) {
      await db.writingStats.update(statId, {
        sessionMinutes: existing.sessionMinutes + minutes,
        updatedAt: now,
      });
    } else {
      await db.writingStats.add({
        id: statId,
        projectId,
        date: dateKey,
        wordsWritten: 0,
        netWordsDelta: 0,
        sessionMinutes: minutes,
        updatedAt: now,
      });
    }
  });
}

export async function updateProjectTargets(
  projectId: string,
  targets: { targetWordCount?: number; dailyWordTarget?: number }
): Promise<void> {
  const now = Date.now();
  const patch: { targetWordCount?: number; dailyWordTarget?: number; updatedAt: number } = {
    updatedAt: now,
  };
  if (typeof targets.targetWordCount === 'number' && Number.isFinite(targets.targetWordCount)) {
    patch.targetWordCount = Math.max(1000, Math.round(targets.targetWordCount));
  }
  if (typeof targets.dailyWordTarget === 'number' && Number.isFinite(targets.dailyWordTarget)) {
    patch.dailyWordTarget = Math.max(50, Math.round(targets.dailyWordTarget));
  }
  await db.projects.update(projectId, patch);
}
