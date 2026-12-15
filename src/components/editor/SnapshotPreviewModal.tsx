import { useMemo, useState } from 'react';
import { History, RotateCcw, Trash2, X } from 'lucide-react';
import { deleteSnapshot, restoreSceneFromSnapshot } from '../../db/snapshotOperations';
import type { Scene, SceneSnapshot } from '../../db/schema';
import { computeParagraphDiff } from '../../utils/textDiff';

interface SnapshotPreviewModalProps {
  snapshot: SceneSnapshot | null;
  currentScene: Scene | null;
  onClose: () => void;
  onRestored: (restoredHtml: string) => void;
}

export function SnapshotPreviewModal({
  snapshot,
  currentScene,
  onClose,
  onRestored,
}: SnapshotPreviewModalProps) {
  const [viewMode, setViewMode] = useState<'diff' | 'snapshot'>('diff');
  const [isBusy, setIsBusy] = useState(false);

  const diffLines = useMemo(() => {
    if (!snapshot || !currentScene) return [];
    return computeParagraphDiff(snapshot.contentText, currentScene.contentText);
  }, [snapshot, currentScene]);

  if (!snapshot || !currentScene) return null;

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(snapshot.createdAt));

  const handleRestore = async () => {
    setIsBusy(true);
    try {
      const restoredHtml = await restoreSceneFromSnapshot(snapshot.id, true);
      if (restoredHtml !== null) {
        onRestored(restoredHtml);
      }
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    setIsBusy(true);
    try {
      await deleteSnapshot(snapshot.id);
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="snapshot-modal-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
              <h2
                id="snapshot-modal-title"
                className="text-sm font-semibold text-[var(--text-primary)] truncate"
              >
                {snapshot.title}
              </h2>
            </div>
            <p className="text-xs text-[var(--text-muted)] font-metrics">
              {formattedDate} · {snapshot.wordCount} words (Current: {currentScene.wordCount} words)
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close snapshot preview"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-2.5">
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-1">
            <button
              type="button"
              onClick={() => setViewMode('diff')}
              className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                viewMode === 'diff'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Diff Comparison
            </button>
            <button
              type="button"
              onClick={() => setViewMode('snapshot')}
              className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                viewMode === 'snapshot'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Full Snapshot Text
            </button>
          </div>

          <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
            Current draft is auto-backed up before restoring
          </span>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[var(--bg-canvas)] space-y-2.5 font-editorial text-sm leading-relaxed">
          {viewMode === 'diff' ? (
            diffLines.length === 0 ? (
              <p className="text-xs font-ui text-[var(--text-muted)]">Both versions are empty.</p>
            ) : (
              diffLines.map((line, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-3 rounded-lg px-3 py-2 ${
                    line.type === 'added'
                      ? 'bg-emerald-500/10 text-[var(--text-primary)]'
                      : line.type === 'removed'
                        ? 'bg-rose-500/10 text-[var(--text-secondary)] line-through'
                        : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <span
                    className={`font-metrics text-xs font-semibold shrink-0 select-none ${
                      line.type === 'added'
                        ? 'text-[var(--status-success)]'
                        : line.type === 'removed'
                          ? 'text-[var(--status-danger)]'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : '·'}
                  </span>
                  <p className="min-w-0 flex-1 whitespace-pre-wrap">{line.text}</p>
                </div>
              ))
            )
          ) : (
            <div className="whitespace-pre-wrap text-[var(--text-primary)] leading-relaxed">
              {snapshot.contentText || 'This snapshot has no text.'}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-5 py-3.5 bg-[var(--bg-panel)]">
          <button
            type="button"
            onClick={handleDelete}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--status-danger)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delete Snapshot</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleRestore}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore This Version</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
