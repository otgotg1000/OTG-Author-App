import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  BookMarked,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  FolderOpen,
  GripVertical,
  Layers,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  ScrollText,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createAct,
  createChapter,
  createResearchNote,
  createScene,
  emptyProjectTrash,
  LABEL_COLOR_HEX,
  moveSceneInDb,
  permanentlyDeleteTrashedItem,
  renameAct,
  renameChapter,
  reorderChaptersInDb,
  restoreAct,
  restoreChapter,
  restoreResearchNote,
  restoreScene,
  trashAct,
  trashChapter,
  trashResearchNote,
  trashScene,
} from '../../db/binderOperations';
import { db, type Chapter, type Project, type Scene } from '../../db/schema';
import { useWorkspaceStore, type StoryBibleTab } from '../../store/useWorkspaceStore';
import {
  buildManuscriptTree,
  countProjectWords,
  getTrashCounts,
} from '../../utils/binderTree';

interface BinderSidebarProps {
  project: Project;
  onCloseMobile?: () => void;
}

interface SortableSceneRowProps {
  scene: Scene;
  isActive: boolean;
  onSelect: () => void;
  onTrash: () => void;
}

function SortableSceneRow({ scene, isActive, onSelect, onTrash }: SortableSceneRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `scene:${scene.id}`,
    data: { type: 'scene', scene },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${
        isActive
          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag scene ${scene.title}`}
        className="rounded p-0.5 text-[var(--text-muted)] opacity-60 hover:opacity-100 cursor-grab active:cursor-grabbing shrink-0"
      >
        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
      >
        {scene.labelColor !== 'none' ? (
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: LABEL_COLOR_HEX[scene.labelColor] }}
            aria-hidden="true"
          />
        ) : (
          <FileText className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{scene.title}</span>
      </button>

      <span className="font-metrics text-[11px] text-[var(--text-muted)] shrink-0">
        {scene.wordCount}
      </span>

      <button
        type="button"
        onClick={onTrash}
        aria-label={`Move scene ${scene.title} to trash`}
        className="rounded p-0.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[var(--status-danger)] transition-opacity shrink-0 cursor-pointer"
      >
        <Trash2 className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  );
}

interface SortableChapterBlockProps {
  chapter: Chapter;
  scenes: Scene[];
  wordCount: number;
  isExpanded: boolean;
  activeSceneId: string | null;
  onToggleExpand: () => void;
  onSelectScene: (sceneId: string) => void;
  onAddScene: () => void;
  onRenameChapter: (newTitle: string) => void;
  onTrashChapter: () => void;
  onTrashScene: (sceneId: string) => void;
}

function SortableChapterBlock({
  chapter,
  scenes,
  wordCount,
  isExpanded,
  activeSceneId,
  onToggleExpand,
  onSelectScene,
  onAddScene,
  onRenameChapter,
  onTrashChapter,
  onTrashScene,
}: SortableChapterBlockProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `chapter:${chapter.id}`,
    data: { type: 'chapter', chapter },
  });

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `chapter-drop:${chapter.id}`,
    data: { type: 'chapter-drop', chapterId: chapter.id },
  });

  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(chapter.title);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  };

  const commitRename = () => {
    setIsEditing(false);
    if (draftTitle.trim() && draftTitle.trim() !== chapter.title) {
      onRenameChapter(draftTitle.trim());
    } else {
      setDraftTitle(chapter.title);
    }
  };

  return (
    <div ref={setNodeRef} style={style} className="space-y-1">
      <div
        ref={setDropRef}
        className={`group flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs transition-colors ${
          isOver ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'
        }`}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag chapter ${chapter.title}`}
          className="rounded p-0.5 text-[var(--text-muted)] opacity-50 hover:opacity-100 cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-label={isExpanded ? `Collapse chapter ${chapter.title}` : `Expand chapter ${chapter.title}`}
          aria-expanded={isExpanded}
          className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
        >
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        {isEditing ? (
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setDraftTitle(chapter.title);
                setIsEditing(false);
              }
            }}
            aria-label="Rename chapter"
            className="min-w-0 flex-1 rounded border border-[var(--accent-primary)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
            autoFocus
          />
        ) : (
          <button
            type="button"
            onClick={onToggleExpand}
            onDoubleClick={() => {
              setDraftTitle(chapter.title);
              setIsEditing(true);
            }}
            className="min-w-0 flex-1 text-left font-medium text-[var(--text-primary)] truncate cursor-pointer"
          >
            {chapter.title}
          </button>
        )}

        <span className="font-metrics text-[11px] text-[var(--text-muted)] shrink-0">
          {wordCount}
        </span>

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftTitle(chapter.title);
              setIsEditing(true);
            }}
            aria-label={`Rename chapter ${chapter.title}`}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onAddScene}
            aria-label={`Add scene to ${chapter.title}`}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--accent-primary)] cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onTrashChapter}
            aria-label={`Move chapter ${chapter.title} to trash`}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="pl-5 space-y-0.5">
          <SortableContext
            items={scenes.map((s) => `scene:${s.id}`)}
            strategy={verticalListSortingStrategy}
          >
            {scenes.map((scene) => (
              <SortableSceneRow
                key={scene.id}
                scene={scene}
                isActive={activeSceneId === scene.id}
                onSelect={() => onSelectScene(scene.id)}
                onTrash={() => onTrashScene(scene.id)}
              />
            ))}
          </SortableContext>
          {scenes.length === 0 && (
            <button
              type="button"
              onClick={onAddScene}
              className="w-full rounded-lg border border-dashed border-[var(--border-subtle)] px-2.5 py-1.5 text-left text-[11px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)] cursor-pointer"
            >
              + Add first scene
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function BinderSidebar({ project, onCloseMobile }: BinderSidebarProps) {
  const {
    activeSceneId,
    activeResearchId,
    viewMode,
    storyBibleTab,
    setActiveProjectId,
    setActiveChapterId,
    setActiveSceneId,
    setActiveResearchId,
    setStoryBibleTab,
  } = useWorkspaceStore();

  const acts = useLiveQuery(
    () => db.acts.where('projectId').equals(project.id).toArray(),
    [project.id],
    []
  );
  const chapters = useLiveQuery(
    () => db.chapters.where('projectId').equals(project.id).toArray(),
    [project.id],
    []
  );
  const scenes = useLiveQuery(
    () => db.scenes.where('projectId').equals(project.id).toArray(),
    [project.id],
    []
  );
  const researchNotes = useLiveQuery(
    () => db.researchNotes.where('projectId').equals(project.id).toArray(),
    [project.id],
    []
  );

  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const [isResearchOpen, setIsResearchOpen] = useState(true);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null);
  const [editingActId, setEditingActId] = useState<string | null>(null);
  const [actDraftTitle, setActDraftTitle] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const tree = useMemo(() => buildManuscriptTree(acts, chapters, scenes), [acts, chapters, scenes]);
  const totalWords = useMemo(() => countProjectWords(chapters, scenes), [chapters, scenes]);
  const activeChapters = useMemo(
    () => chapters.filter((c) => !c.isTrashed).sort((a, b) => a.order - b.order),
    [chapters]
  );
  const activeResearch = useMemo(
    () => researchNotes.filter((n) => !n.isTrashed).sort((a, b) => a.order - b.order),
    [researchNotes]
  );
  const trashedActs = useMemo(() => acts.filter((a) => a.isTrashed), [acts]);
  const trashedChapters = useMemo(() => chapters.filter((c) => c.isTrashed), [chapters]);
  const trashedScenes = useMemo(() => scenes.filter((s) => s.isTrashed), [scenes]);
  const trashedNotes = useMemo(() => researchNotes.filter((n) => n.isTrashed), [researchNotes]);
  const trashCounts = useMemo(
    () => getTrashCounts(acts, chapters, scenes, researchNotes),
    [acts, chapters, scenes, researchNotes]
  );

  const progressPct = Math.min(
    100,
    Math.round((totalWords / Math.max(1, project.targetWordCount)) * 100)
  );

  const toggleChapter = (chapterId: string) => {
    setCollapsedChapters((prev) => ({ ...prev, [chapterId]: !prev[chapterId] }));
  };

  const handleSelectScene = (scene: Scene) => {
    setActiveChapterId(scene.chapterId);
    setActiveSceneId(scene.id);
    onCloseMobile?.();
  };

  const handleSelectResearch = (noteId: string) => {
    setActiveResearchId(noteId);
    onCloseMobile?.();
  };

  const handleAddChapter = async (actId: string | null = null) => {
    const { chapter, scene } = await createChapter(project.id, undefined, actId);
    setActiveChapterId(chapter.id);
    setActiveSceneId(scene.id);
  };

  const handleAddScene = async (chapterId: string) => {
    setCollapsedChapters((prev) => ({ ...prev, [chapterId]: false }));
    const scene = await createScene(project.id, chapterId);
    setActiveChapterId(chapterId);
    setActiveSceneId(scene.id);
  };

  const handleAddAct = async () => {
    await createAct(project.id, `Part ${acts.filter((a) => !a.isTrashed).length + 1}`);
  };

  const handleAddResearch = async () => {
    const note = await createResearchNote(project.id, 'New Note');
    setIsResearchOpen(true);
    setActiveResearchId(note.id);
    onCloseMobile?.();
  };

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as
      | { type: 'chapter'; chapter: Chapter }
      | { type: 'scene'; scene: Scene }
      | undefined;
    if (data?.type === 'chapter') {
      setActiveDragLabel(data.chapter.title);
    } else if (data?.type === 'scene') {
      setActiveDragLabel(data.scene.title);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragLabel(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeStr = String(active.id);
    const overStr = String(over.id);

    if (activeStr.startsWith('chapter:') && overStr.startsWith('chapter:')) {
      const activeChapterId = activeStr.replace('chapter:', '');
      const overChapterId = overStr.replace('chapter:', '');
      await reorderChaptersInDb(project.id, activeChapterId, overChapterId);
      return;
    }

    if (activeStr.startsWith('scene:')) {
      const activeSceneId = activeStr.replace('scene:', '');
      if (overStr.startsWith('scene:')) {
        const overSceneId = overStr.replace('scene:', '');
        const targetScene = scenes.find((s) => s.id === overSceneId && !s.isTrashed);
        if (!targetScene) return;
        const targetChapterScenes = scenes
          .filter((s) => s.chapterId === targetScene.chapterId && !s.isTrashed)
          .sort((a, b) => a.order - b.order);
        const targetIdx = targetChapterScenes.findIndex((s) => s.id === overSceneId);
        await moveSceneInDb(
          project.id,
          activeSceneId,
          targetScene.chapterId,
          targetIdx >= 0 ? targetIdx : undefined
        );
      } else if (overStr.startsWith('chapter-drop:') || overStr.startsWith('chapter:')) {
        const targetChapterId = overStr
          .replace('chapter-drop:', '')
          .replace('chapter:', '');
        await moveSceneInDb(project.id, activeSceneId, targetChapterId);
      }
    }
  };

  const storyBibleLinks: Array<{ tab: StoryBibleTab; label: string; icon: typeof Users }> = [
    { tab: 'characters', label: 'Characters', icon: Users },
    { tab: 'locations', label: 'Locations', icon: MapPin },
    { tab: 'timeline', label: 'Timeline', icon: Clock },
    { tab: 'lore', label: 'Lore & World', icon: ScrollText },
  ];

  return (
    <aside
      aria-label="Manuscript Binder Navigation"
      className="flex h-full w-72 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] select-none"
    >
      {/* Project Header & Word Target */}
      <div className="border-b border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveProjectId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All Projects</span>
          </button>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close Binder panel"
              className="lg:hidden rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="space-y-1">
          <h2 className="font-editorial text-base font-semibold text-[var(--text-primary)] truncate">
            {project.title}
          </h2>
          <div className="flex items-center justify-between text-[11px] font-metrics text-[var(--text-muted)]">
            <span>
              {totalWords.toLocaleString('en-US')} /{' '}
              {project.targetWordCount.toLocaleString('en-US')} words
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Scrollable Binder Tree */}
      <div className="flex-1 overflow-y-auto p-3 space-y-6">
        {/* Manuscript Section */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Manuscript</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleAddAct}
                title="Add Part (Act)"
                aria-label="Add Part (Act)"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Layers className="h-3 w-3" aria-hidden="true" />
                <span>Part</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddChapter(null)}
                aria-label="Add new chapter"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Chapter</span>
              </button>
            </div>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={activeChapters.map((c) => `chapter:${c.id}`)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-3">
                {tree.map((group) => (
                  <div key={group.act?.id ?? 'standalone'} className="space-y-1.5">
                    {group.act && (
                      <div className="group flex items-center justify-between gap-1 px-1.5 pt-1 text-[11px] font-semibold text-[var(--accent-warm)]">
                        {editingActId === group.act.id ? (
                          <input
                            type="text"
                            value={actDraftTitle}
                            onChange={(e) => setActDraftTitle(e.target.value)}
                            onBlur={() => {
                              renameAct(group.act!.id, actDraftTitle);
                              setEditingActId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                renameAct(group.act!.id, actDraftTitle);
                                setEditingActId(null);
                              } else if (e.key === 'Escape') {
                                setEditingActId(null);
                              }
                            }}
                            aria-label="Rename part"
                            className="min-w-0 flex-1 rounded border border-[var(--accent-primary)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]"
                            autoFocus
                          />
                        ) : (
                          <span
                            onDoubleClick={() => {
                              setActDraftTitle(group.act!.title);
                              setEditingActId(group.act!.id);
                            }}
                            className="truncate"
                          >
                            {group.act.title}
                          </span>
                        )}
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleAddChapter(group.act!.id)}
                            aria-label={`Add chapter to ${group.act.title}`}
                            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => trashAct(group.act!.id)}
                            aria-label={`Move part ${group.act.title} to trash`}
                            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}

                    {group.chapters.map(({ chapter, scenes: chScenes, wordCount }) => (
                      <SortableChapterBlock
                        key={chapter.id}
                        chapter={chapter}
                        scenes={chScenes}
                        wordCount={wordCount}
                        isExpanded={!collapsedChapters[chapter.id]}
                        activeSceneId={activeSceneId}
                        onToggleExpand={() => toggleChapter(chapter.id)}
                        onSelectScene={(sceneId) => {
                          const target = chScenes.find((s) => s.id === sceneId);
                          if (target) handleSelectScene(target);
                        }}
                        onAddScene={() => handleAddScene(chapter.id)}
                        onRenameChapter={(nextTitle) => renameChapter(chapter.id, nextTitle)}
                        onTrashChapter={() => trashChapter(chapter.id)}
                        onTrashScene={(sceneId) => trashScene(sceneId)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </SortableContext>

            <DragOverlay>
              {activeDragLabel ? (
                <div className="rounded-lg border border-[var(--accent-primary)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-lg">
                  {activeDragLabel}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </section>

        {/* Story Bible Links */}
        <section className="border-t border-[var(--border-subtle)] pt-4 space-y-1.5">
          <div className="flex items-center gap-1.5 px-1.5 text-xs font-semibold text-[var(--text-secondary)]">
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Story Bible</span>
          </div>
          <div className="space-y-0.5">
            {storyBibleLinks.map((item) => {
              const Icon = item.icon;
              const isActive = viewMode === 'story_bible' && storyBibleTab === item.tab;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => {
                    setStoryBibleTab(item.tab);
                    onCloseMobile?.();
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Research Folder */}
        <section className="border-t border-[var(--border-subtle)] pt-4 space-y-1.5">
          <div className="flex items-center justify-between px-1.5">
            <button
              type="button"
              onClick={() => setIsResearchOpen((v) => !v)}
              aria-expanded={isResearchOpen}
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isResearchOpen ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Research Folder</span>
            </button>

            <button
              type="button"
              onClick={handleAddResearch}
              aria-label="Add new research note"
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--accent-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {isResearchOpen && (
            <div className="pl-3 space-y-0.5">
              {activeResearch.length === 0 ? (
                <p className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                  No research notes yet.
                </p>
              ) : (
                activeResearch.map((note) => (
                  <div
                    key={note.id}
                    className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs ${
                      activeResearchId === note.id
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectResearch(note.id)}
                      className="min-w-0 flex-1 text-left truncate cursor-pointer"
                    >
                      {note.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => trashResearchNote(note.id)}
                      aria-label={`Move note ${note.title} to trash`}
                      className="rounded p-0.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Trash Folder */}
        <section className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
          <div className="flex items-center justify-between px-1.5">
            <button
              type="button"
              onClick={() => setIsTrashOpen((v) => !v)}
              aria-expanded={isTrashOpen}
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isTrashOpen ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Trash</span>
              <span className="font-metrics text-[11px] text-[var(--text-muted)]">
                ({trashCounts.total})
              </span>
            </button>

            {trashCounts.total > 0 && (
              <button
                type="button"
                onClick={() => setConfirmEmptyTrash(true)}
                className="text-[11px] text-[var(--status-danger)] hover:underline cursor-pointer"
              >
                Empty
              </button>
            )}
          </div>

          {isTrashOpen && (
            <div className="pl-3 space-y-1">
              {trashCounts.total === 0 ? (
                <p className="px-2 py-1 text-[11px] text-[var(--text-muted)]">Trash is empty.</p>
              ) : (
                <>
                  {trashedActs.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)]"
                    >
                      <span className="truncate">Part: {act.title}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => restoreAct(act.id)}
                          aria-label={`Restore part ${act.title}`}
                          className="rounded p-1 hover:text-[var(--accent-primary)] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => permanentlyDeleteTrashedItem('act', act.id)}
                          aria-label={`Permanently delete part ${act.title}`}
                          className="rounded p-1 hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {trashedChapters.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)]"
                    >
                      <span className="truncate">Chapter: {ch.title}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => restoreChapter(ch.id)}
                          aria-label={`Restore chapter ${ch.title}`}
                          className="rounded p-1 hover:text-[var(--accent-primary)] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => permanentlyDeleteTrashedItem('chapter', ch.id)}
                          aria-label={`Permanently delete chapter ${ch.title}`}
                          className="rounded p-1 hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {trashedScenes.map((sc) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)]"
                    >
                      <span className="truncate">{sc.title}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => restoreScene(sc.id)}
                          aria-label={`Restore scene ${sc.title}`}
                          className="rounded p-1 hover:text-[var(--accent-primary)] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => permanentlyDeleteTrashedItem('scene', sc.id)}
                          aria-label={`Permanently delete scene ${sc.title}`}
                          className="rounded p-1 hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {trashedNotes.map((note) => (
                    <div
                      key={note.id}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)]"
                    >
                      <span className="truncate">Research: {note.title}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => restoreResearchNote(note.id)}
                          aria-label={`Restore note ${note.title}`}
                          className="rounded p-1 hover:text-[var(--accent-primary)] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => permanentlyDeleteTrashedItem('research', note.id)}
                          aria-label={`Permanently delete note ${note.title}`}
                          className="rounded p-1 hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Empty Trash Confirmation Modal */}
      {confirmEmptyTrash && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="empty-trash-title"
        >
          <div className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 shadow-xl space-y-4">
            <h3 id="empty-trash-title" className="text-sm font-semibold text-[var(--text-primary)]">
              Empty Trash Folder?
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {trashCounts.total} {trashCounts.total === 1 ? 'item' : 'items'} in Trash will be
              permanently deleted and cannot be recovered.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmEmptyTrash(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await emptyProjectTrash(project.id);
                  setConfirmEmptyTrash(false);
                }}
                className="rounded-lg bg-[var(--status-danger)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
