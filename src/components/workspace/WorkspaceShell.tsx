import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookMarked,
  Command,
  Download,
  FileText,
  Moon,
  PanelLeft,
  PanelRight,
  Sun,
  Target,
} from 'lucide-react';
import { updateResearchNote } from '../../db/binderOperations';
import { db, type Project, type SceneSnapshot } from '../../db/schema';
import { createSceneSnapshot } from '../../db/snapshotOperations';
import { useThemeStore, type EditorFontFamily } from '../../store/useThemeStore';
import { useWorkspaceStore, type WorkspaceViewMode } from '../../store/useWorkspaceStore';
import { countProjectWords } from '../../utils/binderTree';
import { stripHtmlToText } from '../../utils/textStats';
import { formatLocalDateKey } from '../../utils/writingStats';
import { FindReplaceModal } from '../editor/FindReplaceModal';
import { NovelTipTapEditor } from '../editor/NovelTipTapEditor';
import { SnapshotPreviewModal } from '../editor/SnapshotPreviewModal';
import { BinderSidebar } from './BinderSidebar';
import { CommandPalette, type PaletteAction } from './CommandPalette';
import { CorkboardView } from './CorkboardView';
import { ExportModal } from './ExportModal';
import { InspectorSidebar } from './InspectorSidebar';
import { OutlinerView } from './OutlinerView';
import { PomodoroWidget } from './PomodoroWidget';
import { QuickReferenceDrawer } from './QuickReferenceDrawer';
import { StoryBibleView } from './StoryBibleView';
import { WritingStatsModal } from './WritingStatsModal';

interface WorkspaceShellProps {
  project: Project;
}

const FONT_CSS_VAR: Record<EditorFontFamily, string> = {
  serif: 'var(--font-serif)',
  sans: 'var(--font-sans)',
  mono: 'var(--font-mono)',
};

const VIEW_TABS: Array<{ id: WorkspaceViewMode; label: string }> = [
  { id: 'editor', label: 'Manuscript' },
  { id: 'corkboard', label: 'Corkboard' },
  { id: 'outliner', label: 'Outliner' },
  { id: 'story_bible', label: 'Story Bible' },
];

export function WorkspaceShell({ project }: WorkspaceShellProps) {
  const { theme, toggleTheme, editorFontFamily, editorFontSize, editorLineHeight, editorMaxWidth } =
    useThemeStore();

  const {
    activeSceneId,
    activeResearchId,
    viewMode,
    isBinderOpen,
    isInspectorOpen,
    isFocusMode,
    setActiveProjectId,
    setActiveSceneId,
    setActiveResearchId,
    setViewMode,
    setStoryBibleTab,
    toggleBinder,
    toggleInspector,
    toggleFocusMode,
    toggleTypewriterMode,
  } = useWorkspaceStore();

  const [mobileBinderOpen, setMobileBinderOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [isQuickRefOpen, setIsQuickRefOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportInitialTab, setExportInitialTab] = useState<'compile' | 'backup'>('compile');
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [selectedSnapshot, setSelectedSnapshot] = useState<SceneSnapshot | null>(null);
  const [externalHtmlRevision, setExternalHtmlRevision] = useState(0);

  const chapters = useLiveQuery(
    () =>
      db.chapters
        .where('projectId')
        .equals(project.id)
        .filter((c) => !c.isTrashed)
        .sortBy('order'),
    [project.id],
    []
  );

  const scenes = useLiveQuery(
    () =>
      db.scenes
        .where('projectId')
        .equals(project.id)
        .filter((s) => !s.isTrashed)
        .sortBy('order'),
    [project.id],
    []
  );

  const researchNotes = useLiveQuery(
    () =>
      db.researchNotes
        .where('projectId')
        .equals(project.id)
        .filter((n) => !n.isTrashed)
        .sortBy('order'),
    [project.id],
    []
  );

  const characters = useLiveQuery(
    () => db.characters.where('projectId').equals(project.id).toArray(),
    [project.id],
    []
  );

  const writingStats = useLiveQuery(
    () => db.writingStats.where('projectId').equals(project.id).toArray(),
    [project.id],
    []
  );

  const todayKey = formatLocalDateKey();
  const todayWords = useMemo(
    () => writingStats.find((s) => s.date === todayKey)?.wordsWritten ?? 0,
    [writingStats, todayKey]
  );

  const activeScene = useMemo(
    () => scenes.find((s) => s.id === activeSceneId) ?? null,
    [scenes, activeSceneId]
  );

  const activeResearch = useMemo(
    () => researchNotes.find((n) => n.id === activeResearchId) ?? null,
    [researchNotes, activeResearchId]
  );

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === activeScene?.chapterId) ?? null,
    [chapters, activeScene?.chapterId]
  );

  const chapterWordCount = useMemo(() => {
    if (!activeChapter) return activeScene?.wordCount ?? 0;
    return scenes
      .filter((s) => s.chapterId === activeChapter.id)
      .reduce((acc, s) => acc + (s.wordCount || 0), 0);
  }, [scenes, activeChapter, activeScene?.wordCount]);

  const bookWordCount = useMemo(() => countProjectWords(chapters, scenes), [chapters, scenes]);

  // Auto-select first available scene if current selection was trashed/missing
  useEffect(() => {
    if (!activeSceneId && !activeResearchId && scenes.length > 0) {
      setActiveSceneId(scenes[0].id);
    }
  }, [activeSceneId, activeResearchId, scenes, setActiveSceneId]);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const paletteActions = useMemo<PaletteAction[]>(
    () => [
      {
        id: 'act-compile',
        group: 'Export & Backup',
        label: 'Compile & Export Manuscript (.docx, .epub, .pdf, .md, .txt)',
        keywords: 'export compile word ebook print',
        onSelect: () => {
          setExportInitialTab('compile');
          setIsExportOpen(true);
        },
      },
      {
        id: 'act-backup',
        group: 'Export & Backup',
        label: 'Full Project Backup (.zip / .json)',
        keywords: 'backup zip json save local computer',
        onSelect: () => {
          setExportInitialTab('backup');
          setIsExportOpen(true);
        },
      },
      {
        id: 'act-view-editor',
        group: 'Workspace Views',
        label: 'Open Manuscript Editor',
        onSelect: () => setViewMode('editor'),
      },
      {
        id: 'act-view-corkboard',
        group: 'Workspace Views',
        label: 'Open Corkboard',
        onSelect: () => setViewMode('corkboard'),
      },
      {
        id: 'act-view-outliner',
        group: 'Workspace Views',
        label: 'Open Manuscript Outliner',
        onSelect: () => setViewMode('outliner'),
      },
      {
        id: 'act-sb-chars',
        group: 'Story Bible',
        label: 'Story Bible: Characters',
        onSelect: () => setStoryBibleTab('characters'),
      },
      {
        id: 'act-sb-locs',
        group: 'Story Bible',
        label: 'Story Bible: Locations',
        onSelect: () => setStoryBibleTab('locations'),
      },
      {
        id: 'act-sb-timeline',
        group: 'Story Bible',
        label: 'Story Bible: Timeline',
        onSelect: () => setStoryBibleTab('timeline'),
      },
      {
        id: 'act-sb-lore',
        group: 'Story Bible',
        label: 'Story Bible: Lore & World Rules',
        onSelect: () => setStoryBibleTab('lore'),
      },
      {
        id: 'act-quickref',
        group: 'Writer Tools',
        label: 'Toggle Quick Reference Drawer',
        onSelect: () => setIsQuickRefOpen((v) => !v),
      },
      {
        id: 'act-stats',
        group: 'Writer Tools',
        label: 'View Word Goals & Writing Streak',
        onSelect: () => setIsStatsOpen(true),
      },
      {
        id: 'act-find',
        group: 'Writer Tools',
        label: 'Find & Replace in Manuscript',
        hint: 'Ctrl+F',
        onSelect: () => setIsFindReplaceOpen(true),
      },
      {
        id: 'act-snapshot',
        group: 'Writer Tools',
        label: 'Take Snapshot of Active Scene',
        hint: 'Ctrl+S',
        onSelect: () => {
          if (activeScene) {
            createSceneSnapshot(activeScene.id).catch(() => {});
          }
        },
      },
      {
        id: 'act-focus',
        group: 'Modes & Theme',
        label: isFocusMode ? 'Exit Focus Mode' : 'Enter Distraction-Free Focus Mode',
        hint: 'Ctrl+Shift+F',
        onSelect: toggleFocusMode,
      },
      {
        id: 'act-typewriter',
        group: 'Modes & Theme',
        label: 'Toggle Typewriter Scrolling Mode',
        onSelect: toggleTypewriterMode,
      },
      {
        id: 'act-theme',
        group: 'Modes & Theme',
        label: theme === 'dark' ? 'Switch to Warm Paper Light Theme' : 'Switch to Low-Glare Dark Theme',
        onSelect: toggleTheme,
      },
      {
        id: 'act-binder',
        group: 'Modes & Theme',
        label: isBinderOpen ? 'Hide Binder Panel' : 'Show Binder Panel',
        onSelect: toggleBinder,
      },
      {
        id: 'act-inspector',
        group: 'Modes & Theme',
        label: isInspectorOpen ? 'Hide Inspector Panel' : 'Show Inspector Panel',
        onSelect: toggleInspector,
      },
      {
        id: 'act-projects',
        group: 'Navigation',
        label: 'Back to All Projects Dashboard',
        onSelect: () => setActiveProjectId(null),
      },
    ],
    [
      activeScene,
      isBinderOpen,
      isFocusMode,
      isInspectorOpen,
      setActiveProjectId,
      setStoryBibleTab,
      setViewMode,
      theme,
      toggleBinder,
      toggleFocusMode,
      toggleInspector,
      toggleTheme,
      toggleTypewriterMode,
    ]
  );

  const handleResearchTextChange = (plainText: string) => {
    if (!activeResearch) return;
    const paragraphs = plainText
      .split(/\n{2,}/)
      .map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`)
      .join('');
    updateResearchNote(activeResearch.id, { contentHtml: paragraphs || '<p></p>' });
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Workspace Top Bar (hidden in Focus Mode) */}
      {!isFocusMode && (
      <header className="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          {/* Desktop Binder Toggle */}
          <button
            type="button"
            onClick={toggleBinder}
            aria-label={isBinderOpen ? 'Hide Binder panel' : 'Show Binder panel'}
            aria-pressed={isBinderOpen}
            className="hidden lg:inline-flex rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Mobile Binder Toggle */}
          <button
            type="button"
            onClick={() => setMobileBinderOpen(true)}
            aria-label="Open Binder panel"
            className="lg:hidden inline-flex rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="font-editorial text-sm font-semibold text-[var(--text-primary)] truncate max-w-[160px] sm:max-w-[240px]">
            {project.title}
          </span>
        </div>

        {/* Center View Mode Switcher */}
        <nav
          aria-label="Workspace View Mode"
          className="hidden sm:flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] p-1 border border-[var(--border-subtle)]"
        >
          {VIEW_TABS.map((tab) => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsStatsOpen(true)}
            aria-label={`Today's writing goal: ${todayWords} of ${project.dailyWordTarget} words`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Target className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span className="font-metrics">
              {todayWords.toLocaleString('en-US')}
              <span className="hidden sm:inline text-[var(--text-muted)]">
                /{project.dailyWordTarget.toLocaleString('en-US')}
              </span>
            </span>
          </button>

          <PomodoroWidget projectId={project.id} />

          <button
            type="button"
            onClick={() => setIsQuickRefOpen((v) => !v)}
            aria-label="Open Quick Reference Drawer"
            aria-expanded={isQuickRefOpen}
            className={`hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isQuickRefOpen
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Reference</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPaletteOpen(true)}
            aria-label="Open Command Palette (Ctrl+K)"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Command className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-metrics hidden xl:inline">Ctrl+K</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExportInitialTab('compile');
              setIsExportOpen(true);
            }}
            aria-label="Compile and Export Manuscript"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span className="hidden xl:inline">Export</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark'
                ? 'Switch to Warm Paper Light Theme'
                : 'Switch to Low-Glare Dark Theme'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[var(--accent-warm)]" aria-hidden="true" />
                <span className="hidden xl:inline">Warm Paper</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span className="hidden xl:inline">Dark Theme</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleInspector}
            aria-label={
              isInspectorOpen ? 'Hide Inspector panel' : 'Show Inspector panel'
            }
            aria-pressed={isInspectorOpen}
            className="hidden lg:inline-flex rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <PanelRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileInspectorOpen(true)}
            aria-label="Open Inspector panel"
            className="lg:hidden inline-flex rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <PanelRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>
      )}

      {/* Mobile View Switcher Bar */}
      {!isFocusMode && (
      <div className="sm:hidden flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5">
        {VIEW_TABS.map((tab) => {
          const active = viewMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      )}

      {/* 3-Panel Body */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Desktop Collapsible Left Binder */}
        {!isFocusMode && (
        <div
          className={`hidden lg:block shrink-0 overflow-hidden transition-[width] duration-200 ease-out ${
            isBinderOpen ? 'w-72' : 'w-0'
          }`}
        >
          {isBinderOpen && <BinderSidebar project={project} />}
        </div>
        )}

        {/* Mobile Binder Drawer */}
        {mobileBinderOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileBinderOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 h-full">
              <BinderSidebar project={project} onCloseMobile={() => setMobileBinderOpen(false)} />
            </div>
          </div>
        )}

        {/* Center Main Canvas */}
        <main className="flex-1 overflow-hidden bg-[var(--bg-canvas)] flex flex-col">
          {viewMode === 'editor' && activeScene && (
            <NovelTipTapEditor
              project={project}
              chapter={activeChapter}
              scene={activeScene}
              chapterWordCount={chapterWordCount}
              bookWordCount={bookWordCount}
              externalHtmlRevision={externalHtmlRevision}
              onOpenFindReplace={() => setIsFindReplaceOpen(true)}
              onOpenQuickReference={() => setIsQuickRefOpen(true)}
            />
          )}

          {viewMode === 'editor' && !activeScene && activeResearch && (
            <div className="flex-1 overflow-y-auto">
            <div
              className="mx-auto px-6 sm:px-10 py-10 space-y-6"
              style={{ maxWidth: `calc(${editorMaxWidth}ch + 5rem)` }}
            >
              <div className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
                <p className="text-xs text-[var(--text-muted)]">
                  Research Folder · {
                    activeResearch.category === 'riset'
                      ? 'Research'
                      : activeResearch.category === 'ide'
                        ? 'Raw Idea'
                        : activeResearch.category === 'referensi'
                          ? 'Reference'
                          : 'Clipping'
                  }
                </p>
                <input
                  type="text"
                  value={activeResearch.title}
                  onChange={(e) =>
                    updateResearchNote(activeResearch.id, { title: e.target.value })
                  }
                  aria-label="Research note title"
                  className="w-full bg-transparent font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] focus:outline-none"
                  placeholder="Research note title..."
                />
              </div>

              <textarea
                value={stripHtmlToText(activeResearch.contentHtml)}
                onChange={(e) => handleResearchTextChange(e.target.value)}
                aria-label="Research note content"
                placeholder="Write references, clippings, or raw ideas here..."
                rows={16}
                className="w-full min-h-[50vh] bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none"
                style={{
                  fontFamily: FONT_CSS_VAR[editorFontFamily],
                  fontSize: `${editorFontSize}px`,
                  lineHeight: editorLineHeight,
                }}
              />
            </div>
            </div>
          )}

          {viewMode === 'editor' && !activeScene && !activeResearch && (
            <div className="flex h-full items-center justify-center p-8 text-center">
              <div className="max-w-md space-y-3">
                <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
                <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                  Select or create a scene in the Binder
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Use the Binder panel on the left to choose a scene to write or add a new chapter.
                </p>
              </div>
            </div>
          )}

          {viewMode === 'corkboard' && (
            <CorkboardView
              project={project}
              chapters={chapters}
              scenes={scenes}
              onOpenScene={(sceneId) => setActiveSceneId(sceneId)}
            />
          )}

          {viewMode === 'outliner' && (
            <OutlinerView
              project={project}
              chapters={chapters}
              scenes={scenes}
              characters={characters}
              onOpenScene={(sceneId) => setActiveSceneId(sceneId)}
            />
          )}

          {viewMode === 'story_bible' && (
            <StoryBibleView
              project={project}
              scenes={scenes}
              onOpenScene={(sceneId) => setActiveSceneId(sceneId)}
            />
          )}
        </main>

        {/* Desktop Collapsible Right Inspector */}
        {!isFocusMode && (
        <div
          className={`hidden lg:block shrink-0 overflow-hidden transition-[width] duration-200 ease-out ${
            isInspectorOpen ? 'w-72' : 'w-0'
          }`}
        >
          {isInspectorOpen && (
            <InspectorSidebar
              projectId={project.id}
              activeScene={activeScene}
              activeResearch={activeResearch}
              onOpenSnapshot={(snap) => setSelectedSnapshot(snap)}
            />
          )}
        </div>
        )}

        {/* Mobile Inspector Drawer */}
        {!isFocusMode && mobileInspectorOpen && (
          <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileInspectorOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 h-full">
              <InspectorSidebar
                projectId={project.id}
                activeScene={activeScene}
                activeResearch={activeResearch}
                onOpenSnapshot={(snap) => {
                  setSelectedSnapshot(snap);
                  setMobileInspectorOpen(false);
                }}
                onCloseMobile={() => setMobileInspectorOpen(false)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Find & Replace Modal */}
      <FindReplaceModal
        isOpen={isFindReplaceOpen}
        onClose={() => setIsFindReplaceOpen(false)}
        projectId={project.id}
        activeScene={activeScene}
        allActiveScenes={scenes}
        onActiveSceneReplaced={() => setExternalHtmlRevision((n) => n + 1)}
        onJumpToScene={(sceneId) => setActiveSceneId(sceneId)}
      />

      {/* Quick Reference Drawer */}
      <QuickReferenceDrawer
        projectId={project.id}
        isOpen={isQuickRefOpen}
        onClose={() => setIsQuickRefOpen(false)}
      />

      {/* Writing Goals & Streak Modal */}
      <WritingStatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        project={project}
        bookWordCount={bookWordCount}
        stats={writingStats}
      />

      {/* Compile, Export & Backup Modal */}
      <ExportModal
        isOpen={isExportOpen}
        initialTab={exportInitialTab}
        onClose={() => setIsExportOpen(false)}
        project={project}
        chapters={chapters}
        scenes={scenes}
      />

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        chapters={chapters}
        scenes={scenes}
        researchNotes={researchNotes}
        actions={paletteActions}
        onSelectScene={(sceneId) => setActiveSceneId(sceneId)}
        onSelectResearch={(noteId) => setActiveResearchId(noteId)}
      />

      {/* Snapshot Diff & Restore Modal */}
      <SnapshotPreviewModal
        snapshot={selectedSnapshot}
        currentScene={activeScene}
        onClose={() => setSelectedSnapshot(null)}
        onRestored={() => setExternalHtmlRevision((n) => n + 1)}
      />
    </div>
  );
}
