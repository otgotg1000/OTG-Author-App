import { useEffect, useState } from 'react';
import { Flame, Target, X } from 'lucide-react';
import type { DailyWritingStat, Project } from '../../db/schema';
import { updateProjectTargets } from '../../db/statsOperations';
import {
  buildLast7DaysStats,
  calculateWritingStreak,
  computeGoalProgress,
  formatLocalDateKey,
} from '../../utils/writingStats';

interface WritingStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  bookWordCount: number;
  stats: DailyWritingStat[];
}

export function WritingStatsModal({
  isOpen,
  onClose,
  project,
  bookWordCount,
  stats,
}: WritingStatsModalProps) {
  const [dailyInput, setDailyInput] = useState(String(project.dailyWordTarget));
  const [bookInput, setBookInput] = useState(String(project.targetWordCount));
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDailyInput(String(project.dailyWordTarget));
    setBookInput(String(project.targetWordCount));
  }, [project.dailyWordTarget, project.targetWordCount]);

  if (!isOpen) return null;

  const todayKey = formatLocalDateKey();
  const todayStat = stats.find((s) => s.date === todayKey);
  const todayWords = todayStat?.wordsWritten ?? 0;
  const todayMinutes = todayStat?.sessionMinutes ?? 0;
  const streak = calculateWritingStreak(stats, todayKey);
  const dailyProgress = computeGoalProgress(todayWords, project.dailyWordTarget);
  const bookProgress = computeGoalProgress(bookWordCount, project.targetWordCount);
  const recentBars = buildLast7DaysStats(stats, todayKey);
  const maxBarWords = Math.max(project.dailyWordTarget, ...recentBars.map((b) => b.wordsWritten), 100);

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProjectTargets(project.id, {
      dailyWordTarget: Number(dailyInput) || project.dailyWordTarget,
      targetWordCount: Number(bookInput) || project.targetWordCount,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 id="stats-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
              Word Goals & Writing Productivity
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close writing stats"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-6 max-h-[82vh] overflow-y-auto">
          {/* Streak & Today Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Today&apos;s Goal</span>
                <span className="font-metrics">{dailyProgress.percent}%</span>
              </div>
              <p className="font-metrics text-xl font-semibold text-[var(--text-primary)]">
                {todayWords.toLocaleString('en-US')}{' '}
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  / {project.dailyWordTarget.toLocaleString('en-US')} words
                </span>
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                  style={{ width: `${dailyProgress.percent}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--text-muted)] font-metrics">
                {dailyProgress.isReached
                  ? 'Daily goal reached'
                  : `${dailyProgress.remaining.toLocaleString('en-US')} words to go`}
                {todayMinutes > 0 ? ` · ${todayMinutes} min focused` : ''}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Writing Streak</span>
                <Flame className="h-4 w-4 text-[var(--accent-warm)]" aria-hidden="true" />
              </div>
              <p className="font-metrics text-xl font-semibold text-[var(--text-primary)]">
                {streak} {streak === 1 ? 'day' : 'days'} in a row
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-warm)] transition-all"
                  style={{ width: `${bookProgress.percent}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--text-muted)] font-metrics">
                Manuscript: {bookWordCount.toLocaleString('en-US')} /{' '}
                {project.targetWordCount.toLocaleString('en-US')} ({bookProgress.percent}%)
              </p>
            </div>
          </div>

          {/* 7-day bar overview */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
              Last 7 Days Activity
            </h3>
            <div className="grid grid-cols-7 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              {recentBars.map((bar) => {
                const heightPct = Math.max(
                  6,
                  Math.round((bar.wordsWritten / maxBarWords) * 100)
                );
                return (
                  <div key={bar.date} className="flex flex-col items-center gap-1.5">
                    <span className="font-metrics text-[10px] text-[var(--text-muted)]">
                      {bar.wordsWritten}
                    </span>
                    <div className="flex h-20 w-full items-end justify-center">
                      <div
                        className={`w-5 rounded-t transition-all ${
                          bar.wordsWritten >= project.dailyWordTarget
                            ? 'bg-[var(--status-success)]'
                            : bar.wordsWritten > 0
                              ? 'bg-[var(--accent-primary)]'
                              : 'bg-[var(--border-subtle)]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`${bar.date}: ${bar.wordsWritten} words`}
                      />
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">{bar.label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Editable Targets */}
          <form
            onSubmit={handleSaveTargets}
            className="space-y-3 border-t border-[var(--border-subtle)] pt-4"
          >
            <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
              Adjust Project Targets
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="target-daily-input"
                  className="block text-[11px] text-[var(--text-muted)]"
                >
                  Daily Target (words)
                </label>
                <input
                  id="target-daily-input"
                  type="number"
                  min={50}
                  step={50}
                  value={dailyInput}
                  onChange={(e) => setDailyInput(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-metrics text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="target-book-input"
                  className="block text-[11px] text-[var(--text-muted)]"
                >
                  Total Novel Target (words)
                </label>
                <input
                  id="target-book-input"
                  type="number"
                  min={1000}
                  step={1000}
                  value={bookInput}
                  onChange={(e) => setBookInput(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-metrics text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[var(--status-success)]">
                {savedNotice ? 'Targets updated successfully.' : ''}
              </span>
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
              >
                Save Targets
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
