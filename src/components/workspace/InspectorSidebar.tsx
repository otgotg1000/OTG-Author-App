import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, History, X } from 'lucide-react';
import {
  LABEL_COLOR_HEX,
  LABEL_COLOR_NAMES,
  SCENE_STATUS_LABELS,
  updateResearchNote,
  updateSceneFields,
} from '../../db/binderOperations';
import { createSceneSnapshot } from '../../db/snapshotOperations';
import {
  db,
  type LabelColorKey,
  type ResearchNote,
  type Scene,
  type SceneSnapshot,
  type SceneStatus,
} from '../../db/schema';
import { estimateReadingMinutes } from '../../utils/textStats';

interface InspectorSidebarProps {
  projectId: string;
  activeScene: Scene | null;
  activeResearch: ResearchNote | null;
  onOpenSnapshot: (snapshot: SceneSnapshot) => void;
  onCloseMobile?: () => void;
}

const LABEL_KEYS: LabelColorKey[] = ['none', 'indigo', 'amber', 'emerald', 'rose', 'sky', 'slate'];

export function InspectorSidebar({
  projectId,
  activeScene,
  activeResearch,
  onOpenSnapshot,
  onCloseMobile,
}: InspectorSidebarProps) {
  const [snapshotTitleInput, setSnapshotTitleInput] = useState('');
  const [isSavingSnapshot, setIsSavingSnapshot] = useState(false);

  const characters = useLiveQuery(
    () => db.characters.where('projectId').equals(projectId).toArray(),
    [projectId],
    []
  );

  const snapshots = useLiveQuery(
    async (): Promise<SceneSnapshot[]> =>
      activeScene
        ? db.snapshots
            .where('sceneId')
            .equals(activeScene.id)
            .reverse()
            .sortBy('createdAt')
        : [],
    [activeScene?.id],
    []
  );

  const handleTakeSnapshot = async () => {
    if (!activeScene) return;
    setIsSavingSnapshot(true);
    try {
      await createSceneSnapshot(activeScene.id, snapshotTitleInput);
      setSnapshotTitleInput('');
    } finally {
      setIsSavingSnapshot(false);
    }
  };

  return (
    <aside
      aria-label="Metadata Inspector"
      className="flex h-full w-72 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-panel)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
        <h2 className="text-xs font-semibold text-[var(--text-secondary)]">Inspector</h2>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close Inspector panel"
            className="lg:hidden rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {activeScene ? (
          <>
            {/* Synopsis */}
            <section className="space-y-1.5">
              <label
                htmlFor="inspector-synopsis"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Scene Synopsis
              </label>
              <textarea
                id="inspector-synopsis"
                rows={4}
                value={activeScene.synopsis}
                onChange={(e) =>
                  updateSceneFields(activeScene.id, { synopsis: e.target.value })
                }
                placeholder="Brief summary of what happens in this scene..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
              />
            </section>

            {/* Metadata */}
            <section className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">Metadata</h3>

              <div className="space-y-1">
                <label
                  htmlFor="inspector-status"
                  className="block text-[11px] text-[var(--text-muted)]"
                >
                  Progress Status
                </label>
                <select
                  id="inspector-status"
                  value={activeScene.status}
                  onChange={(e) =>
                    updateSceneFields(activeScene.id, {
                      status: e.target.value as SceneStatus,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  {Object.entries(SCENE_STATUS_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-[var(--text-muted)]">
                  Color Label · {LABEL_COLOR_NAMES[activeScene.labelColor]}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {LABEL_KEYS.map((colorKey) => {
                    const selected = activeScene.labelColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() =>
                          updateSceneFields(activeScene.id, { labelColor: colorKey })
                        }
                        aria-label={`Label ${LABEL_COLOR_NAMES[colorKey]}`}
                        aria-pressed={selected}
                        className={`h-5 w-5 rounded-full border transition-transform cursor-pointer ${
                          selected
                            ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-panel)] scale-110'
                            : 'border-[var(--border-strong)] opacity-80 hover:opacity-100'
                        }`}
                        style={{
                          backgroundColor:
                            colorKey === 'none' ? 'var(--bg-canvas)' : LABEL_COLOR_HEX[colorKey],
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="inspector-pov"
                  className="block text-[11px] text-[var(--text-muted)]"
                >
                  Point of View (POV)
                </label>
                <input
                  id="inspector-pov"
                  type="text"
                  list="project-pov-characters"
                  value={activeScene.povName}
                  onChange={(e) =>
                    updateSceneFields(activeScene.id, { povName: e.target.value })
                  }
                  placeholder="POV character name"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <datalist id="project-pov-characters">
                  {characters.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
            </section>

            {/* Author Notes */}
            <section className="space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
              <label
                htmlFor="inspector-notes"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Author Notes
              </label>
              <textarea
                id="inspector-notes"
                rows={4}
                value={activeScene.authorNotes}
                onChange={(e) =>
                  updateSceneFields(activeScene.id, { authorNotes: e.target.value })
                }
                placeholder="Scene research notes, revision reminders, or atmosphere details..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
              />
            </section>

            {/* Scene Metrics & Snapshots */}
            <section className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-metrics">
                <span>{activeScene.wordCount} words</span>
                <span>{activeScene.charCount} chars</span>
                <span>~{estimateReadingMinutes(activeScene.wordCount)} min</span>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Snapshots ({snapshots.length})</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={snapshotTitleInput}
                    onChange={(e) => setSnapshotTitleInput(e.target.value)}
                    placeholder="Version label (optional)"
                    aria-label="New snapshot label"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleTakeSnapshot}
                    disabled={isSavingSnapshot}
                    aria-label="Take Snapshot"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save</span>
                  </button>
                </div>

                {snapshots.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    No snapshots yet. Save a version backup before making major revisions.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                    {snapshots.map((snap) => (
                      <button
                        key={snap.id}
                        type="button"
                        onClick={() => onOpenSnapshot(snap)}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {snap.title}
                          </span>
                          <span className="font-metrics text-[11px] text-[var(--text-muted)] shrink-0">
                            {snap.wordCount} words
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] font-metrics">
                          {new Intl.DateTimeFormat('en-US', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(snap.createdAt))}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        ) : activeResearch ? (
          <section className="space-y-4">
            <div className="space-y-1">
              <label
                htmlFor="research-category"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Research Category
              </label>
              <select
                id="research-category"
                value={activeResearch.category}
                onChange={(e) =>
                  updateResearchNote(activeResearch.id, {
                    category: e.target.value as ResearchNote['category'],
                  })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              >
                <option value="riset">Research</option>
                <option value="ide">Raw Idea</option>
                <option value="referensi">Reference</option>
                <option value="kliping">Clipping</option>
              </select>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Research notes are auto-saved locally and excluded from compiled manuscript exports.
            </p>
          </section>
        ) : (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Select a scene or research note in the Binder to edit its synopsis and metadata.
          </p>
        )}
      </div>
    </aside>
  );
}
