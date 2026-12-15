import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  FileUp,
  FolderOpen,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { importBackupArchiveOrJson } from '../../db/backupOperations';
import {
  createNovelProject,
  deleteProjectCompletely,
} from '../../db/binderOperations';
import { db, seedSampleProject, type Project } from '../../db/schema';
import { ensurePersistentStorage, getBackupReminderStatus } from '../../db/storage';
import { useThemeStore } from '../../store/useThemeStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { countProjectWords } from '../../utils/binderTree';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

const COVER_COLORS = [
  { key: '#7F5AF0', label: 'Indigo' },
  { key: '#E5A93C', label: 'Amber' },
  { key: '#38B27A', label: 'Emerald' },
  { key: '#4EA8DE', label: 'Ocean Blue' },
  { key: '#E06C75', label: 'Rose' },
];

export function WelcomeDashboard() {
  const { theme, toggleTheme } = useThemeStore();
  const { setActiveProjectId, setActiveChapterId, setActiveSceneId } = useWorkspaceStore();

  const projects = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray(), [], []);
  const allChapters = useLiveQuery(() => db.chapters.toArray(), [], []);
  const allScenes = useLiveQuery(() => db.scenes.toArray(), [], []);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // New project form state
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('');
  const [targetWordCount, setTargetWordCount] = useState('50000');
  const [dailyWordTarget, setDailyWordTarget] = useState('1000');
  const [synopsis, setSynopsis] = useState('');
  const [coverColor, setCoverColor] = useState(COVER_COLORS[0].key);
  const [formError, setFormError] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ensurePersistentStorage().catch(() => {});
  }, []);

  const projectMetricsMap = useMemo(() => {
    const map = new Map<
      string,
      { chapterCount: number; sceneCount: number; wordCount: number }
    >();
    for (const p of projects) {
      const chs = allChapters.filter((c) => c.projectId === p.id && !c.isTrashed);
      const scs = allScenes.filter((s) => s.projectId === p.id && !s.isTrashed);
      map.set(p.id, {
        chapterCount: chs.length,
        sceneCount: scs.length,
        wordCount: countProjectWords(chs, scs),
      });
    }
    return map;
  }, [projects, allChapters, allScenes]);

  const openProject = async (projectId: string) => {
    const firstChapter = await db.chapters
      .where('projectId')
      .equals(projectId)
      .filter((c) => !c.isTrashed)
      .sortBy('order');
    const firstScene = firstChapter[0]
      ? (
          await db.scenes
            .where('chapterId')
            .equals(firstChapter[0].id)
            .filter((s) => !s.isTrashed)
            .sortBy('order')
        )[0]
      : undefined;

    setActiveProjectId(projectId);
    setActiveChapterId(firstChapter[0]?.id ?? null);
    setActiveSceneId(firstScene?.id ?? null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Novel title is required.');
      return;
    }
    setFormError(null);
    setIsBusy(true);
    try {
      const { project, firstChapter, firstScene } = await createNovelProject({
        title,
        author,
        genre,
        synopsis,
        targetWordCount: Number(targetWordCount),
        dailyWordTarget: Number(dailyWordTarget),
        coverColor,
      });
      setIsCreateOpen(false);
      setTitle('');
      setAuthor('');
      setGenre('');
      setSynopsis('');
      setActiveProjectId(project.id);
      setActiveChapterId(firstChapter.id);
      setActiveSceneId(firstScene.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create new project.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateSample = async () => {
    setIsBusy(true);
    setNotice(null);
    try {
      const project = await seedSampleProject();
      await openProject(project.id);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create sample project.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsBusy(true);
    setNotice(null);
    try {
      const imported = await importBackupArchiveOrJson(file);
      setNotice({
        type: 'info',
        text: `Project "${imported.title}" was imported into IndexedDB.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to import backup file.',
      });
    } finally {
      setIsBusy(false);
      if (importInputRef.current) {
        importInputRef.current.value = '';
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    setIsBusy(true);
    try {
      await deleteProjectCompletely(projectToDelete.id);
      setNotice({
        type: 'info',
        text: `Project "${projectToDelete.title}" has been permanently deleted from this browser.`,
      });
      setProjectToDelete(null);
    } finally {
      setIsBusy(false);
    }
  };

  const formatUpdatedDate = (ts: number) =>
    new Intl.DateTimeFormat('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ts));

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <span className="font-editorial text-xl font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
            OTG Author App
          </span>

          <nav
            aria-label="Dashboard Navigation"
            className="hidden sm:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]"
          >
            <a
              href="#saved-projects"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Saved Projects
            </a>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Novel
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Import Backup
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Switch to Warm Paper Light Theme'
                  : 'Switch to Low-Glare Dark Theme'
              }
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[var(--accent-warm)]" aria-hidden="true" />
                  <span>Warm Paper</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Dark Theme</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 space-y-12">
        {/* Welcome Header */}
        <section className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between border-b border-[var(--border-subtle)] pb-10">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Offline Writing Studio · Local IndexedDB Storage
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text-primary)] text-balance">
              Your Manuscript Desk
            </h1>
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              Start a new book, reopen drafts stored safely in your browser, or restore a project
              from a local backup archive.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-medium text-[var(--accent-foreground)] transition-colors hover:bg-[var(--accent-primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create New Novel</span>
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              disabled={isBusy}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>Import .json / .zip</span>
            </button>

            <input
              ref={importInputRef}
              type="file"
              accept=".json,.zip,application/json,application/zip"
              onChange={handleImportBackup}
              className="hidden"
              aria-label="Choose a JSON or ZIP backup file to import"
            />

            <PWAInstallButton />
          </div>
        </section>

        {notice && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-sm flex items-center justify-between gap-4 ${
              notice.type === 'error'
                ? 'border-[var(--status-danger)]/40 bg-[var(--bg-panel)] text-[var(--status-danger)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-primary)]'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Saved Projects List */}
        <section id="saved-projects" className="space-y-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Saved Novel Projects
            </h2>
            <span className="font-metrics text-xs text-[var(--text-muted)]">
              {projects.length} {projects.length === 1 ? 'project' : 'projects'} in IndexedDB
            </span>
          </div>

          {projects.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-10 text-center space-y-5">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <BookOpen className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
                  No manuscripts in this browser yet
                </h3>
                <p className="text-sm text-[var(--text-secondary)]">
                  Create your first novel project, or load a sample manuscript to explore the
                  chapter and scene structure.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Start New Novel</span>
                </button>
                <button
                  type="button"
                  onClick={handleCreateSample}
                  disabled={isBusy}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-[var(--accent-warm)]" aria-hidden="true" />
                  <span>Load Sample Manuscript</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((project) => {
                const metrics = projectMetricsMap.get(project.id) ?? {
                  chapterCount: 0,
                  sceneCount: 0,
                  wordCount: 0,
                };
                const progressPct = Math.min(
                  100,
                  Math.round((metrics.wordCount / Math.max(1, project.targetWordCount)) * 100)
                );
                const backupInfo = getBackupReminderStatus(project.lastBackupAt);

                return (
                  <article
                    key={project.id}
                    className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: project.coverColor || '#7F5AF0' }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{project.genre || 'Fiction'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{project.author}</span>
                          </div>
                          <h3 className="font-editorial text-xl font-semibold text-[var(--text-primary)] truncate">
                            {project.title}
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => setProjectToDelete(project)}
                          aria-label={`Delete project ${project.title}`}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--status-danger)] shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      {project.synopsis && (
                        <p className="text-sm text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                          {project.synopsis}
                        </p>
                      )}

                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-metrics text-[var(--text-primary)]">
                            {metrics.wordCount.toLocaleString('en-US')} /{' '}
                            {project.targetWordCount.toLocaleString('en-US')} words
                          </span>
                          <span className="font-metrics text-[var(--text-muted)]">
                            {progressPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)] font-metrics">
                        <span>{metrics.chapterCount} ch</span>
                        <span aria-hidden="true">·</span>
                        <span>{metrics.sceneCount} scenes</span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {formatUpdatedDate(project.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                      <span className="text-xs text-[var(--text-muted)] truncate">
                        {backupInfo.level === 'never' ? 'Not backed up yet' : backupInfo.message}
                      </span>
                      <button
                        type="button"
                        onClick={() => openProject(project.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-foreground)] transition-colors hover:bg-[var(--accent-primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open Manuscript</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Create Novel Modal */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-novel-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="create-novel-title"
                className="font-editorial text-xl font-semibold text-[var(--text-primary)]"
              >
                Create New Novel Project
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Close new novel modal"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="novel-title" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Novel Title *
                </label>
                <input
                  id="novel-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Rain Over the Old Harbor"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="novel-author" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Author Name
                  </label>
                  <input
                    id="novel-author"
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Your pen name"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="novel-genre" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Genre
                  </label>
                  <input
                    id="novel-genre"
                    type="text"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="Fantasy, Mystery, Drama..."
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="novel-target" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Total Word Target
                  </label>
                  <input
                    id="novel-target"
                    type="number"
                    min={1000}
                    step={1000}
                    value={targetWordCount}
                    onChange={(e) => setTargetWordCount(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-metrics text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="novel-daily" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Daily Word Target
                  </label>
                  <input
                    id="novel-daily"
                    type="number"
                    min={100}
                    step={100}
                    value={dailyWordTarget}
                    onChange={(e) => setDailyWordTarget(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-metrics text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Book Spine Color
                </span>
                <div className="flex items-center gap-2.5">
                  {COVER_COLORS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setCoverColor(c.key)}
                      aria-label={`Choose color ${c.label}`}
                      aria-pressed={coverColor === c.key}
                      className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                        coverColor === c.key
                          ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-panel)] scale-105'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.key }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="novel-synopsis" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Premise / Short Synopsis
                </label>
                <textarea
                  id="novel-synopsis"
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="A brief summary of your story's central premise..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
                />
              </div>

              {formError && <p className="text-xs text-[var(--status-danger)]">{formError}</p>}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {isBusy ? 'Saving...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Project Confirmation Modal */}
      {projectToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 shadow-xl space-y-4">
            <h2
              id="delete-project-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Permanently Delete Project?
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              All chapters, scenes, research notes, snapshots, and Story Bible entries inside{' '}
              <strong className="text-[var(--text-primary)]">{projectToDelete.title}</strong> will
              be permanently removed from browser storage.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isBusy}
                className="rounded-lg bg-[var(--status-danger)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
