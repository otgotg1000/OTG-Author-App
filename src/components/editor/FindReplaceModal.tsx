import { useMemo, useState } from 'react';
import { CaseSensitive, Replace, Search, X } from 'lucide-react';
import { updateSceneContent } from '../../db/binderOperations';
import { replaceGloballyInProject } from '../../db/snapshotOperations';
import type { Scene } from '../../db/schema';
import { findMatchesInText, replaceInHtmlPreservingTags } from '../../utils/findReplace';

interface FindReplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  activeScene: Scene | null;
  allActiveScenes: Scene[];
  onActiveSceneReplaced: (nextHtml: string) => void;
  onJumpToScene: (sceneId: string) => void;
}

export function FindReplaceModal({
  isOpen,
  onClose,
  projectId,
  activeScene,
  allActiveScenes,
  onActiveSceneReplaced,
  onJumpToScene,
}: FindReplaceModalProps) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [scope, setScope] = useState<'local' | 'global'>('local');
  const [matchCase, setMatchCase] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const localMatches = useMemo(() => {
    if (!activeScene || !query) return [];
    return findMatchesInText(activeScene.contentText, query, matchCase);
  }, [activeScene, query, matchCase]);

  const globalResults = useMemo(() => {
    if (!query) return [];
    return allActiveScenes
      .map((scene) => ({
        scene,
        matches: findMatchesInText(scene.contentText, query, matchCase),
      }))
      .filter((entry) => entry.matches.length > 0);
  }, [allActiveScenes, query, matchCase]);

  const totalGlobalMatches = useMemo(
    () => globalResults.reduce((acc, item) => acc + item.matches.length, 0),
    [globalResults]
  );

  if (!isOpen) return null;

  const handleReplaceNextLocal = async () => {
    if (!activeScene || !query) return;
    const res = replaceInHtmlPreservingTags(activeScene.contentHtml, query, replacement, {
      matchCase,
      replaceAll: false,
    });
    if (res.count > 0) {
      await updateSceneContent(activeScene.id, res.html);
      onActiveSceneReplaced(res.html);
      setStatusMessage('1 occurrence replaced in the active scene.');
    } else {
      setStatusMessage('Text not found in the active scene.');
    }
  };

  const handleReplaceAll = async () => {
    if (!query) return;
    setIsBusy(true);
    setStatusMessage(null);
    try {
      if (scope === 'local') {
        if (!activeScene) return;
        const res = replaceInHtmlPreservingTags(activeScene.contentHtml, query, replacement, {
          matchCase,
          replaceAll: true,
        });
        if (res.count > 0) {
          await updateSceneContent(activeScene.id, res.html);
          onActiveSceneReplaced(res.html);
          setStatusMessage(`${res.count} occurrence(s) replaced in "${activeScene.title}".`);
        } else {
          setStatusMessage('No matches found in the active scene.');
        }
      } else {
        const result = await replaceGloballyInProject(projectId, query, replacement, matchCase);
        if (activeScene) {
          const localRes = replaceInHtmlPreservingTags(activeScene.contentHtml, query, replacement, {
            matchCase,
            replaceAll: true,
          });
          if (localRes.count > 0) {
            onActiveSceneReplaced(localRes.html);
          }
        }
        setStatusMessage(
          result.totalReplacements > 0
            ? `${result.totalReplacements} occurrence(s) replaced across ${result.scenesUpdated} scene(s).`
            : 'No matches found across the manuscript.'
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-16"
      role="dialog"
      aria-modal="true"
      aria-labelledby="find-replace-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 id="find-replace-title" className="text-sm font-semibold text-[var(--text-primary)]">
              Find & Replace
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Find & Replace dialog"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scope Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
            <button
              type="button"
              onClick={() => setScope('local')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                scope === 'local'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Active Scene
            </button>
            <button
              type="button"
              onClick={() => setScope('global')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                scope === 'global'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Entire Manuscript
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMatchCase((v) => !v)}
            aria-pressed={matchCase}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              matchCase
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
            }`}
          >
            <CaseSensitive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Match Case</span>
          </button>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="find-query" className="block text-xs text-[var(--text-secondary)]">
              Find word or phrase
            </label>
            <input
              id="find-query"
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setStatusMessage(null);
              }}
              placeholder="Type text to search..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              autoFocus
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="replace-text" className="block text-xs text-[var(--text-secondary)]">
              Replace with
            </label>
            <input
              id="replace-text"
              type="text"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="Replacement text..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-metrics text-xs text-[var(--text-muted)]">
            {query
              ? scope === 'local'
                ? `${localMatches.length} match${localMatches.length === 1 ? '' : 'es'} in active scene`
                : `${totalGlobalMatches} match${totalGlobalMatches === 1 ? '' : 'es'} across ${globalResults.length} scene${globalResults.length === 1 ? '' : 's'}`
              : 'Enter a keyword to preview matches'}
          </span>

          <div className="flex items-center gap-2">
            {scope === 'local' && (
              <button
                type="button"
                onClick={handleReplaceNextLocal}
                disabled={!query || localMatches.length === 0 || isBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-45 cursor-pointer"
              >
                <Replace className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Replace Next</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleReplaceAll}
              disabled={
                !query ||
                isBusy ||
                (scope === 'local' ? localMatches.length === 0 : totalGlobalMatches === 0)
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45 cursor-pointer"
            >
              <span>{scope === 'local' ? 'Replace All' : 'Replace Across Manuscript'}</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <p role="status" className="text-xs text-[var(--accent-warm)]">
            {statusMessage}
          </p>
        )}

        {/* Match Preview List */}
        {query && (
          <div className="max-h-56 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
            {scope === 'local' ? (
              localMatches.length === 0 ? (
                <p className="p-3 text-xs text-[var(--text-muted)]">Not found in this scene.</p>
              ) : (
                localMatches.slice(0, 20).map((m, i) => (
                  <div key={`${m.index}-${i}`} className="px-3 py-2 text-xs text-[var(--text-secondary)]">
                    {m.snippet}
                  </div>
                ))
              )
            ) : globalResults.length === 0 ? (
              <p className="p-3 text-xs text-[var(--text-muted)]">
                No matches found in the manuscript.
              </p>
            ) : (
              globalResults.map((group) => (
                <div key={group.scene.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToScene(group.scene.id);
                        onClose();
                      }}
                      className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      {group.scene.title}
                    </button>
                    <span className="font-metrics text-[11px] text-[var(--text-muted)]">
                      {group.matches.length} matched
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    {group.matches[0]?.snippet}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
