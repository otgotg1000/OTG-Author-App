import { useMemo, useState } from 'react';
import { ArrowUpRight, Plus, Search } from 'lucide-react';
import {
  createScene,
  LABEL_COLOR_HEX,
  LABEL_COLOR_NAMES,
  SCENE_STATUS_LABELS,
  updateSceneFields,
} from '../../db/binderOperations';
import type {
  Chapter,
  Character,
  LabelColorKey,
  Project,
  Scene,
  SceneStatus,
} from '../../db/schema';
import { filterScenes } from '../../utils/writingStats';

interface OutlinerViewProps {
  project: Project;
  chapters: Chapter[];
  scenes: Scene[];
  characters: Character[];
  onOpenScene: (sceneId: string) => void;
}

const LABEL_KEYS: LabelColorKey[] = ['none', 'indigo', 'amber', 'emerald', 'rose', 'sky', 'slate'];

export function OutlinerView({
  project,
  chapters,
  scenes,
  characters,
  onOpenScene,
}: OutlinerViewProps) {
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<SceneStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const chapterMap = useMemo(() => {
    const map = new Map<string, Chapter>();
    chapters.forEach((c) => map.set(c.id, c));
    return map;
  }, [chapters]);

  const orderedScenes = useMemo(() => {
    const chapterOrder = new Map<string, number>();
    chapters
      .slice()
      .sort((a, b) => a.order - b.order)
      .forEach((ch, idx) => chapterOrder.set(ch.id, idx));

    return scenes.slice().sort((a, b) => {
      const chDiff = (chapterOrder.get(a.chapterId) ?? 999) - (chapterOrder.get(b.chapterId) ?? 999);
      if (chDiff !== 0) return chDiff;
      return a.order - b.order;
    });
  }, [chapters, scenes]);

  const filteredScenes = useMemo(
    () =>
      filterScenes(orderedScenes, {
        chapterId: chapterFilter,
        status: statusFilter,
        query: searchQuery,
      }),
    [orderedScenes, chapterFilter, statusFilter, searchQuery]
  );

  const totalFilteredWords = useMemo(
    () => filteredScenes.reduce((acc, s) => acc + (s.wordCount || 0), 0),
    [filteredScenes]
  );

  const handleAddScene = async () => {
    const targetChapterId = chapterFilter !== 'all' ? chapterFilter : chapters[0]?.id;
    if (!targetChapterId) return;
    await createScene(project.id, targetChapterId);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div className="space-y-1">
            <h1 className="font-editorial text-2xl font-semibold text-[var(--text-primary)]">
              Manuscript Outliner
            </h1>
            <p className="text-xs text-[var(--text-muted)] font-metrics">
              {chapters.length} chapters · {filteredScenes.length} scenes ·{' '}
              {totalFilteredWords.toLocaleString('en-US')} words
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddScene}
            disabled={chapters.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Scene</span>
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search outliner rows"
              placeholder="Search scenes, synopsis, or POV..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            aria-label="Filter outliner by chapter"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">All Chapters</option>
            {chapters
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title}
                </option>
              ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SceneStatus | 'all')}
            aria-label="Filter outliner by status"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            {Object.entries(SCENE_STATUS_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <datalist id="outliner-pov-characters">
          {characters.map((c) => (
            <option key={c.id} value={c.name} />
          ))}
        </datalist>

        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
          <table className="w-full min-w-[940px] text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-3 font-medium w-36">Chapter</th>
                <th className="px-3 py-3 font-medium w-44">Scene Title</th>
                <th className="px-3 py-3 font-medium min-w-[230px]">Synopsis</th>
                <th className="px-3 py-3 font-medium w-32">Status</th>
                <th className="px-3 py-3 font-medium w-32">POV</th>
                <th className="px-3 py-3 font-medium w-28">Label</th>
                <th className="px-3 py-3 font-medium text-right w-16">Words</th>
                <th className="px-3 py-3 font-medium text-right w-20">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredScenes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    No scenes match your current filters.
                  </td>
                </tr>
              ) : (
                filteredScenes.map((sc) => (
                  <tr key={sc.id} className="hover:bg-[var(--bg-hover)]/40 align-middle">
                    <td className="px-3 py-2 text-[var(--text-muted)] truncate max-w-[144px]">
                      {chapterMap.get(sc.chapterId)?.title ?? 'No Chapter'}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={sc.title}
                        onChange={(e) => updateSceneFields(sc.id, { title: e.target.value })}
                        aria-label={`Row title ${sc.title}`}
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 font-medium text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={sc.synopsis}
                        onChange={(e) => updateSceneFields(sc.id, { synopsis: e.target.value })}
                        aria-label={`Row synopsis ${sc.title}`}
                        placeholder="Write a brief synopsis..."
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-canvas)] focus:text-[var(--text-primary)] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={sc.status}
                        onChange={(e) =>
                          updateSceneFields(sc.id, { status: e.target.value as SceneStatus })
                        }
                        aria-label={`Row status ${sc.title}`}
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
                      >
                        {Object.entries(SCENE_STATUS_LABELS).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        list="outliner-pov-characters"
                        value={sc.povName}
                        onChange={(e) => updateSceneFields(sc.id, { povName: e.target.value })}
                        aria-label={`Row POV ${sc.title}`}
                        placeholder="—"
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-canvas)] focus:text-[var(--text-primary)] focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0 border border-[var(--border-subtle)]"
                          style={{
                            backgroundColor:
                              sc.labelColor === 'none'
                                ? 'transparent'
                                : LABEL_COLOR_HEX[sc.labelColor],
                          }}
                          aria-hidden="true"
                        />
                        <select
                          value={sc.labelColor}
                          onChange={(e) =>
                            updateSceneFields(sc.id, {
                              labelColor: e.target.value as LabelColorKey,
                            })
                          }
                          aria-label={`Row color label ${sc.title}`}
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-1 text-[11px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
                        >
                          {LABEL_KEYS.map((key) => (
                            <option key={key} value={key}>
                              {LABEL_COLOR_NAMES[key]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-metrics text-[var(--text-primary)]">
                      {sc.wordCount.toLocaleString('en-US')}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenScene(sc.id)}
                        aria-label={`Open scene ${sc.title} in editor`}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
                      >
                        <span>Write</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
