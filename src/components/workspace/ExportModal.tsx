import { useEffect, useMemo, useState } from 'react';
import { saveAs } from 'file-saver';
import { Archive, Check, Download, FileText, ShieldCheck, X } from 'lucide-react';
import { exportProjectAsJsonBackup, exportProjectAsZipBackup } from '../../db/backupOperations';
import type { Chapter, Project, Scene } from '../../db/schema';
import {
  ensurePersistentStorage,
  formatBytes,
  getBackupReminderStatus,
  type StorageHealthReport,
} from '../../db/storage';
import {
  compileToDocxBlob,
  compileToEpubBlob,
  compileToMarkdown,
  compileToPdfBlob,
  compileToPlainText,
  sanitizeFilename,
  type ExportFormat,
  type ExportPageSize,
} from '../../utils/exportManuscript';

interface ExportModalProps {
  isOpen: boolean;
  initialTab?: 'compile' | 'backup';
  onClose: () => void;
  project: Project;
  chapters: Chapter[];
  scenes: Scene[];
}

const FORMAT_ITEMS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'docx', label: 'DOCX', desc: 'Publisher-standard Word document' },
  { id: 'epub', label: 'EPUB', desc: 'Standard digital e-book format' },
  { id: 'pdf', label: 'PDF', desc: 'Print-ready & layout preview' },
  { id: 'md', label: 'Markdown', desc: 'Structured plain text (.md)' },
  { id: 'txt', label: 'Plain Text', desc: 'Universal plain text (.txt)' },
];

export function ExportModal({
  isOpen,
  initialTab = 'compile',
  onClose,
  project,
  chapters,
  scenes,
}: ExportModalProps) {
  const [activeTab, setActiveTab] = useState<'compile' | 'backup'>(initialTab);
  const [format, setFormat] = useState<ExportFormat>('docx');
  const [includedChapterIds, setIncludedChapterIds] = useState<string[]>([]);
  const [includeTitlePage, setIncludeTitlePage] = useState(true);
  const [includeChapterTitles, setIncludeChapterTitles] = useState(true);
  const [autoNumberChapters, setAutoNumberChapters] = useState(false);
  const [sceneBreakSeparator, setSceneBreakSeparator] = useState('* * *');
  const [pageSize, setPageSize] = useState<ExportPageSize>('a5');
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [storageHealth, setStorageHealth] = useState<StorageHealthReport | null>(null);

  const orderedChapters = useMemo(
    () => chapters.filter((c) => !c.isTrashed).sort((a, b) => a.order - b.order),
    [chapters]
  );

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setStatusMessage(null);
      setIncludedChapterIds(orderedChapters.map((c) => c.id));
      ensurePersistentStorage().then(setStorageHealth).catch(() => {});
    }
  }, [isOpen, initialTab, orderedChapters]);

  const chapterWordCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const sc of scenes) {
      if (!sc.isTrashed) {
        map.set(sc.chapterId, (map.get(sc.chapterId) ?? 0) + (sc.wordCount || 0));
      }
    }
    return map;
  }, [scenes]);

  const selectedWords = useMemo(
    () =>
      includedChapterIds.reduce((sum, id) => sum + (chapterWordCounts.get(id) ?? 0), 0),
    [includedChapterIds, chapterWordCounts]
  );

  if (!isOpen) return null;

  const toggleChapter = (chapterId: string) => {
    setIncludedChapterIds((prev) =>
      prev.includes(chapterId) ? prev.filter((id) => id !== chapterId) : [...prev, chapterId]
    );
  };

  const handleCompile = async () => {
    if (includedChapterIds.length === 0) {
      setStatusMessage({ type: 'err', text: 'Select at least one chapter to compile.' });
      return;
    }

    setIsBusy(true);
    setStatusMessage(null);
    const options = {
      includedChapterIds,
      includeTitlePage,
      includeChapterTitles,
      autoNumberChapters,
      sceneBreakSeparator,
      pageSize,
    };
    const baseName = sanitizeFilename(project.title);

    try {
      if (format === 'txt') {
        const text = compileToPlainText(project, orderedChapters, scenes, options);
        saveAs(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${baseName}.txt`);
      } else if (format === 'md') {
        const md = compileToMarkdown(project, orderedChapters, scenes, options);
        saveAs(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${baseName}.md`);
      } else if (format === 'docx') {
        const blob = await compileToDocxBlob(project, orderedChapters, scenes, options);
        saveAs(blob, `${baseName}.docx`);
      } else if (format === 'epub') {
        const blob = await compileToEpubBlob(project, orderedChapters, scenes, options);
        saveAs(blob, `${baseName}.epub`);
      } else if (format === 'pdf') {
        const blob = compileToPdfBlob(project, orderedChapters, scenes, options);
        saveAs(blob, `${baseName}.pdf`);
      }
      setStatusMessage({
        type: 'ok',
        text: `Manuscript compiled and downloaded as ${baseName}.${format}.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to compile manuscript.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleBackupZip = async () => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const filename = await exportProjectAsZipBackup(project.id);
      setStatusMessage({
        type: 'ok',
        text: `Full archive backup "${filename}" downloaded.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create ZIP backup.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleBackupJson = async () => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const result = await exportProjectAsJsonBackup(project.id);
      if (result === 'cancelled') {
        setStatusMessage(null);
      } else {
        setStatusMessage({
          type: 'ok',
          text:
            result === 'file-system-api'
              ? 'JSON backup saved directly to your computer folder.'
              : 'JSON backup downloaded.',
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save JSON backup.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const backupStatus = getBackupReminderStatus(project.lastBackupAt);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-3">
            <h2 id="export-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
              Compile Manuscript & Project Backup
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close compile and backup dialog"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-5 pt-2 gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('compile');
              setStatusMessage(null);
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'compile'
                ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Compile & Export Manuscript</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('backup');
              setStatusMessage(null);
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'backup'
                ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Project Backup (.zip / .json)</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {statusMessage && (
            <div
              role="status"
              className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                statusMessage.type === 'ok'
                  ? 'border-[var(--status-success)]/40 bg-[var(--bg-canvas)] text-[var(--status-success)]'
                  : 'border-[var(--status-danger)]/40 bg-[var(--bg-canvas)] text-[var(--status-danger)]'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {activeTab === 'compile' ? (
            <>
              {/* Output Format */}
              <section className="space-y-2">
                <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Output Format (100% Client-Side)
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {FORMAT_ITEMS.map((item) => {
                    const active = format === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFormat(item.id)}
                        className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <p className="font-metrics text-xs font-semibold text-[var(--text-primary)]">
                          .{item.id}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)] line-clamp-2">
                          {item.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Chapter Selection + Formatting Options */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Included Chapters ({includedChapterIds.length}/{orderedChapters.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setIncludedChapterIds(
                          includedChapterIds.length === orderedChapters.length
                            ? []
                            : orderedChapters.map((c) => c.id)
                        )
                      }
                      className="text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      {includedChapterIds.length === orderedChapters.length
                        ? 'Clear All'
                        : 'Select All'}
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
                    {orderedChapters.map((ch) => {
                      const checked = includedChapterIds.includes(ch.id);
                      const words = chapterWordCounts.get(ch.id) ?? 0;
                      return (
                        <label
                          key={ch.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-[var(--bg-hover)]/50"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChapter(ch.id)}
                              className="accent-[var(--accent-primary)]"
                            />
                            <span className="truncate text-[var(--text-primary)]">{ch.title}</span>
                          </span>
                          <span className="font-metrics text-[11px] text-[var(--text-muted)] shrink-0">
                            {words.toLocaleString('en-US')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="font-metrics text-[11px] text-[var(--text-muted)]">
                    Selected total: {selectedWords.toLocaleString('en-US')} words
                  </p>
                </section>

                <section className="space-y-3">
                  <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Layout & Numbering Options
                  </span>

                  <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeTitlePage}
                        onChange={(e) => setIncludeTitlePage(e.target.checked)}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Include title page & author name</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeChapterTitles}
                        onChange={(e) => setIncludeChapterTitles(e.target.checked)}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Show chapter headings</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoNumberChapters}
                        onChange={(e) => setAutoNumberChapters(e.target.checked)}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Auto-number chapters (Chapter 1, Chapter 2...)</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="export-scene-break"
                        className="block text-[11px] text-[var(--text-muted)]"
                      >
                        Scene Separator
                      </label>
                      <select
                        id="export-scene-break"
                        value={sceneBreakSeparator}
                        onChange={(e) => setSceneBreakSeparator(e.target.value)}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      >
                        <option value="* * *">* * *</option>
                        <option value="~ ~ ~">~ ~ ~</option>
                        <option value="---">---</option>
                        <option value="">None</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="export-page-size"
                        className="block text-[11px] text-[var(--text-muted)]"
                      >
                        Page Size
                      </label>
                      <select
                        id="export-page-size"
                        value={pageSize}
                        onChange={(e) => setPageSize(e.target.value as ExportPageSize)}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      >
                        <option value="a5">A5 (Novel Trim)</option>
                        <option value="a4">A4 (Standard Manuscript)</option>
                      </select>
                    </div>
                  </div>
                </section>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              {/* Storage & Backup Reminder Health */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
                  <span>Browser Data Safety Status</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{backupStatus.message}</p>
                {storageHealth && (
                  <p className="font-metrics text-[11px] text-[var(--text-muted)]">
                    Persistent storage: {storageHealth.isPersisted ? 'Granted' : 'Standard'} · Used{' '}
                    {formatBytes(storageHealth.usageBytes)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                      Full Project Archive (.zip)
                    </h3>
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Contains all project JSON data, snapshots, Story Bible, character portraits,
                      and a readable Markdown manuscript copy.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleBackupZip}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download .zip Backup</span>
                  </button>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                      Save JSON Backup to Computer
                    </h3>
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Save directly to a local folder via the File System Access API or standard
                      browser download.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleBackupJson}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save .json Backup</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Close
          </button>

          {activeTab === 'compile' && (
            <button
              type="button"
              disabled={isBusy || includedChapterIds.length === 0}
              onClick={handleCompile}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isBusy ? 'Compiling...' : `Compile & Download .${format}`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
