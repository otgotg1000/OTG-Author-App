import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowUpRight, GripVertical, Plus, Search } from 'lucide-react';
import {
  createScene,
  LABEL_COLOR_HEX,
  LABEL_COLOR_NAMES,
  moveSceneInDb,
  SCENE_STATUS_LABELS,
  updateSceneFields,
} from '../../db/binderOperations';
import type { Chapter, LabelColorKey, Project, Scene, SceneStatus } from '../../db/schema';
import { filterScenes } from '../../utils/writingStats';

interface CorkboardViewProps {
  project: Project;
  chapters: Chapter[];
  scenes: Scene[];
  onOpenScene: (sceneId: string) => void;
}

const LABEL_KEYS: LabelColorKey[] = ['none', 'indigo', 'amber', 'emerald', 'rose', 'sky', 'slate'];

interface SortableCorkCardProps {
  scene: Scene;
  chapterTitle: string;
  onOpenScene: (sceneId: string) => void;
}

function SortableCorkCard({ scene, chapterTitle, onOpenScene }: SortableCorkCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: scene.id,
    data: { scene },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] transition-colors hover:border-[var(--border-strong)]"
    >
      {/* Top label hairline */}
      <div
        className="h-1 w-full shrink-0"
        style={{
          backgroundColor:
            scene.labelColor === 'none' ? 'transparent' : LABEL_COLOR_HEX[scene.labelColor],
        }}
        aria-hidden="true"
      />

      <div className="flex flex-1 flex-col gap-3 p-4">
        {/* Card Header: Drag handle + chapter + word count */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Drag card ${scene.title}`}
              className="rounded p-0.5 text-[var(--text-muted)] opacity-65 hover:opacity-100 hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="truncate">{chapterTitle}</span>
          </div>

          <span className="font-metrics shrink-0">
            {scene.wordCount.toLocaleString('en-US')} words
          </span>
        </div>

        {/* Inline Editable Title */}
        <input
          type="text"
          value={scene.title}
          onChange={(e) => updateSceneFields(scene.id, { title: e.target.value })}
          aria-label={`Scene title ${scene.title}`}
          placeholder="Scene title..."
          className="w-full bg-transparent font-editorial text-base font-semibold text-[var(--text-primary)] focus:outline-none focus:underline"
        />

        {/* Inline Editable Synopsis */}
        <textarea
          rows={3}
          value={scene.synopsis}
          onChange={(e) => updateSceneFields(scene.id, { synopsis: e.target.value })}
          aria-label={`Scene synopsis ${scene.title}`}
          placeholder="Plot summary or scene beats..."
          className="w-full flex-1 rounded-lg border border-transparent bg-[var(--bg-canvas)]/60 px-2.5 py-2 text-xs leading-relaxed text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-canvas)] focus:text-[var(--text-primary)] focus:outline-none resize-none"
        />

        {/* Card Footer: Status, Label, POV & Open button */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex items-center gap-2 min-w-0">
            <select
              value={scene.status}
              onChange={(e) =>
                updateSceneFields(scene.id, { status: e.target.value as SceneStatus })
              }
              aria-label={`Scene status ${scene.title}`}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
            >
              {Object.entries(SCENE_STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={scene.labelColor}
              onChange={(e) =>
                updateSceneFields(scene.id, { labelColor: e.target.value as LabelColorKey })
              }
              aria-label={`Scene color label ${scene.title}`}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
            >
              {LABEL_KEYS.map((key) => (
                <option key={key} value={key}>
                  {LABEL_COLOR_NAMES[key]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onOpenScene(scene.id)}
            aria-label={`Open scene ${scene.title} in editor`}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

export function CorkboardView({ project, chapters, scenes, onOpenScene }: CorkboardViewProps) {
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<SceneStatus | 'all'>('all');
  const [labelFilter, setLabelFilter] = useState<LabelColorKey | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDragScene, setActiveDragScene] = useState<Scene | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const chapterMap = useMemo(() => {
    const map = new Map<string, Chapter>();
    chapters.forEach((c) => map.set(c.id, c));
    return map;
  }, [chapters]);

  // Sort scenes consistently by chapter order, then scene order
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
        labelColor: labelFilter,
        query: searchQuery,
      }),
    [orderedScenes, chapterFilter, statusFilter, labelFilter, searchQuery]
  );

  const handleAddScene = async () => {
    const targetChapterId =
      chapterFilter !== 'all' ? chapterFilter : chapters[0]?.id;
    if (!targetChapterId) return;
    await createScene(project.id, targetChapterId);
  };

  const handleDragStart = (event: DragStartEvent) => {
    const scene = scenes.find((s) => s.id === String(event.active.id)) ?? null;
    setActiveDragScene(scene);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragScene(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeSceneId = String(active.id);
    const overSceneId = String(over.id);
    const targetScene = scenes.find((s) => s.id === overSceneId && !s.isTrashed);
    if (!targetScene) return;

    const targetChapterScenes = scenes
      .filter((s) => s.chapterId === targetScene.chapterId && !s.isTrashed)
      .sort((a, b) => a.order - b.order);

    const targetIndex = targetChapterScenes.findIndex((s) => s.id === overSceneId);
    await moveSceneInDb(
      project.id,
      activeSceneId,
      targetScene.chapterId,
      targetIndex >= 0 ? targetIndex : undefined
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        {/* Header & Primary Action */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div className="space-y-1">
            <h1 className="font-editorial text-2xl font-semibold text-[var(--text-primary)]">
              Corkboard
            </h1>
            <p className="text-xs text-[var(--text-muted)] font-metrics">
              {filteredScenes.length} of {scenes.length} scenes shown · Drag cards to reorder or
              move across chapters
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

        {/* Filter Bar */}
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
              aria-label="Search scene cards"
              placeholder="Search title, synopsis, or POV..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            aria-label="Filter by chapter"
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
            aria-label="Filter by scene status"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            {Object.entries(SCENE_STATUS_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value as LabelColorKey | 'all')}
            aria-label="Filter by color label"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">All Labels</option>
            {LABEL_KEYS.map((key) => (
              <option key={key} value={key}>
                {LABEL_COLOR_NAMES[key]}
              </option>
            ))}
          </select>
        </div>

        {/* Cards Grid */}
        {filteredScenes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-panel)]/50 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No matching scene cards
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Adjust your search filters above or add a new scene to the manuscript.
            </p>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={filteredScenes.map((s) => s.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredScenes.map((sc) => (
                  <SortableCorkCard
                    key={sc.id}
                    scene={sc}
                    chapterTitle={chapterMap.get(sc.chapterId)?.title ?? 'No Chapter'}
                    onOpenScene={onOpenScene}
                  />
                ))}
              </div>
            </SortableContext>

            <DragOverlay>
              {activeDragScene ? (
                <div className="w-72 rounded-xl border border-[var(--accent-primary)] bg-[var(--bg-elevated)] p-4 shadow-xl space-y-1.5">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {chapterMap.get(activeDragScene.chapterId)?.title ?? 'Chapter'}
                  </p>
                  <p className="font-editorial text-sm font-semibold text-[var(--text-primary)]">
                    {activeDragScene.title}
                  </p>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>
    </div>
  );
}
