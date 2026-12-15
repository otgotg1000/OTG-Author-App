import type { DailyWritingStat, LabelColorKey, Scene, SceneStatus } from '../db/schema';

export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateKey(dateKey: string, offsetDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + offsetDays);
  return formatLocalDateKey(dt);
}

export function computeWordDelta(
  previousWordCount: number,
  nextWordCount: number
): { wordsAdded: number; netDelta: number } {
  const prev = Math.max(0, previousWordCount || 0);
  const next = Math.max(0, nextWordCount || 0);
  const netDelta = next - prev;
  return {
    wordsAdded: netDelta > 0 ? netDelta : 0,
    netDelta,
  };
}

export interface GoalProgress {
  current: number;
  target: number;
  percent: number;
  remaining: number;
  isReached: boolean;
}

export function computeGoalProgress(current: number, target: number): GoalProgress {
  const safeCurrent = Math.max(0, current || 0);
  const safeTarget = Math.max(1, target || 1);
  const percent = Math.min(100, Math.round((safeCurrent / safeTarget) * 100));
  const remaining = Math.max(0, safeTarget - safeCurrent);
  return {
    current: safeCurrent,
    target: safeTarget,
    percent,
    remaining,
    isReached: safeCurrent >= safeTarget,
  };
}

/**
 * Computes consecutive writing days ending today (or yesterday if today has 0 words so far).
 */
export function calculateWritingStreak(
  stats: Pick<DailyWritingStat, 'date' | 'wordsWritten'>[],
  todayKey: string = formatLocalDateKey()
): number {
  const activeDates = new Set(
    stats.filter((s) => (s.wordsWritten || 0) > 0).map((s) => s.date)
  );
  if (activeDates.size === 0) return 0;

  let cursor = activeDates.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  if (!activeDates.has(cursor)) return 0;

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

export interface RecentDayBar {
  date: string;
  label: string;
  wordsWritten: number;
}

export function buildLast7DaysStats(
  stats: Pick<DailyWritingStat, 'date' | 'wordsWritten'>[],
  todayKey: string = formatLocalDateKey()
): RecentDayBar[] {
  const byDate = new Map<string, number>();
  for (const s of stats) {
    byDate.set(s.date, (byDate.get(s.date) ?? 0) + Math.max(0, s.wordsWritten || 0));
  }

  const dayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
  const bars: RecentDayBar[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dateKey = shiftDateKey(todayKey, offset);
    const [y, m, d] = dateKey.split('-').map(Number);
    const label = dayFormatter.format(new Date(y, (m || 1) - 1, d || 1));
    bars.push({
      date: dateKey,
      label,
      wordsWritten: byDate.get(dateKey) ?? 0,
    });
  }
  return bars;
}

export interface SceneFilterOptions {
  chapterId?: string | 'all';
  status?: SceneStatus | 'all';
  labelColor?: LabelColorKey | 'all';
  query?: string;
}

export function filterScenes(scenes: Scene[], options: SceneFilterOptions): Scene[] {
  const q = (options.query ?? '').trim().toLowerCase();
  return scenes.filter((scene) => {
    if (scene.isTrashed) return false;
    if (options.chapterId && options.chapterId !== 'all' && scene.chapterId !== options.chapterId) {
      return false;
    }
    if (options.status && options.status !== 'all' && scene.status !== options.status) {
      return false;
    }
    if (
      options.labelColor &&
      options.labelColor !== 'all' &&
      scene.labelColor !== options.labelColor
    ) {
      return false;
    }
    if (q) {
      const haystack = `${scene.title} ${scene.synopsis} ${scene.povName}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function formatTimerSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
