import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Extension } from '@tiptap/core';
import CharacterCount from '@tiptap/extension-character-count';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookMarked,
  Camera,
  Eye,
  Heading1,
  Heading2,
  Italic,
  Maximize2,
  Minimize2,
  Quote,
  Redo2,
  Search,
  Sparkles,
  Strikethrough,
  Type,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { updateSceneContent, updateSceneFields } from '../../db/binderOperations';
import { createSceneSnapshot } from '../../db/snapshotOperations';
import type { Chapter, Project, Scene } from '../../db/schema';
import { useThemeStore, type EditorFontFamily } from '../../store/useThemeStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { estimateReadingMinutes } from '../../utils/textStats';

interface NovelTipTapEditorProps {
  project: Project;
  chapter: Chapter | null;
  scene: Scene;
  chapterWordCount: number;
  bookWordCount: number;
  externalHtmlRevision: number;
  onOpenFindReplace: () => void;
  onOpenQuickReference: () => void;
}

const FONT_CSS_VAR: Record<EditorFontFamily, string> = {
  serif: 'var(--font-serif)',
  sans: 'var(--font-sans)',
  mono: 'var(--font-mono)',
};

const ActiveBlockHighlight = Extension.create({
  name: 'activeBlockHighlight',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('activeBlockHighlight'),
        props: {
          decorations(state) {
            const { $from } = state.selection;
            if ($from.depth < 1) return DecorationSet.empty;
            const pos = $from.before(1);
            const node = state.doc.nodeAt(pos);
            if (!node) return DecorationSet.empty;
            return DecorationSet.create(state.doc, [
              Decoration.node(pos, pos + node.nodeSize, { class: 'aksara-active-block' }),
            ]);
          },
        },
      }),
    ];
  },
});

export function NovelTipTapEditor({
  project,
  chapter,
  scene,
  chapterWordCount,
  bookWordCount,
  externalHtmlRevision,
  onOpenFindReplace,
  onOpenQuickReference,
}: NovelTipTapEditorProps) {
  const {
    editorFontFamily,
    editorFontSize,
    editorLineHeight,
    editorMaxWidth,
    setEditorFontFamily,
    setEditorFontSize,
    setEditorLineHeight,
    setEditorMaxWidth,
  } = useThemeStore();

  const {
    isFocusMode,
    isTypewriterMode,
    isParagraphFocus,
    toggleFocusMode,
    setFocusMode,
    toggleTypewriterMode,
    toggleParagraphFocus,
  } = useWorkspaceStore();

  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [snapshotToast, setSnapshotToast] = useState<string | null>(null);
  const [isTypographyOpen, setIsTypographyOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingHtmlRef = useRef<string | null>(null);
  const pendingSceneIdRef = useRef<string>(scene.id);
  const lastAppliedHtmlRef = useRef<string>(scene.contentHtml);
  const typewriterRef = useRef(isTypewriterMode);

  useEffect(() => {
    typewriterRef.current = isTypewriterMode;
  }, [isTypewriterMode]);

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const html = pendingHtmlRef.current;
    const targetSceneId = pendingSceneIdRef.current;
    if (html !== null) {
      pendingHtmlRef.current = null;
      await updateSceneContent(targetSceneId, html);
      setSaveState('saved');
    }
  }, []);

  const scheduleAutoSave = useCallback((targetSceneId: string, html: string) => {
    pendingSceneIdRef.current = targetSceneId;
    pendingHtmlRef.current = html;
    lastAppliedHtmlRef.current = html;
    setSaveState('saving');

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(async () => {
      saveTimerRef.current = null;
      const toSave = pendingHtmlRef.current;
      const id = pendingSceneIdRef.current;
      if (toSave !== null) {
        pendingHtmlRef.current = null;
        await updateSceneContent(id, toSave);
        setSaveState('saved');
      }
    }, 350);
  }, []);

  const centerCursorInViewport = useCallback((editorInstance: ReturnType<typeof useEditor>) => {
    if (!typewriterRef.current || !editorInstance || !scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    try {
      const { head } = editorInstance.state.selection;
      const coords = editorInstance.view.coordsAtPos(head);
      const rect = container.getBoundingClientRect();
      const targetY = rect.top + rect.height * 0.45;
      const delta = coords.top - targetY;
      if (Math.abs(delta) > 8) {
        container.scrollTop += delta;
      }
    } catch {
      // Ignore transient selection coordinates while editor mounts
    }
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Placeholder.configure({
        placeholder: 'Begin writing the opening line of this scene...',
      }),
      CharacterCount,
      ActiveBlockHighlight,
    ],
    content: scene.contentHtml || '<p></p>',
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      scheduleAutoSave(pendingSceneIdRef.current, html);
      centerCursorInViewport(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      centerCursorInViewport(ed);
    },
  });

  // Flush and load new content when switching active scene
  useEffect(() => {
    if (!editor) return;
    if (pendingSceneIdRef.current !== scene.id) {
      flushPendingSave().then(() => {
        pendingSceneIdRef.current = scene.id;
        const nextHtml = scene.contentHtml || '<p></p>';
        lastAppliedHtmlRef.current = nextHtml;
        editor.commands.setContent(nextHtml, { emitUpdate: false });
        setSaveState('saved');
      });
    }
  }, [scene.id, scene.contentHtml, editor, flushPendingSave]);

  // Sync external updates (e.g. Snapshot Restore or Global Find & Replace)
  useEffect(() => {
    if (!editor) return;
    if (scene.id === pendingSceneIdRef.current && scene.contentHtml !== lastAppliedHtmlRef.current) {
      lastAppliedHtmlRef.current = scene.contentHtml;
      editor.commands.setContent(scene.contentHtml || '<p></p>', { emitUpdate: false });
    }
  }, [externalHtmlRevision, scene.contentHtml, scene.id, editor]);

  // Flush on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (pendingHtmlRef.current !== null) {
        updateSceneContent(pendingSceneIdRef.current, pendingHtmlRef.current).catch(() => {});
      }
    };
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleBrowserFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe contexts
    }
  }, []);

  const handleManualSnapshot = useCallback(async () => {
    await flushPendingSave();
    const created = await createSceneSnapshot(scene.id);
    if (created) {
      setSnapshotToast(`Snapshot saved (${created.wordCount} words)`);
      window.setTimeout(() => setSnapshotToast(null), 2600);
    }
  }, [flushPendingSave, scene.id]);

  // Keyboard shortcuts (Ctrl+Shift+F Focus Mode, Ctrl+S Save/Snapshot, Ctrl+F Find/Replace)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFocusMode();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleManualSnapshot();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onOpenFindReplace();
      } else if (e.key === 'Escape' && isFocusMode && !document.fullscreenElement) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleFocusMode, setFocusMode, isFocusMode, handleManualSnapshot, onOpenFindReplace]);

  const insertSceneBreak = () => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent('<p style="text-align: center">* * *</p><p></p>')
      .run();
  };

  const liveWordCount = useMemo(() => {
    if (!editor) return scene.wordCount;
    return editor.storage.characterCount?.words?.() ?? scene.wordCount;
  }, [editor, scene.wordCount, editor?.state.doc]);

  const liveCharCount = useMemo(() => {
    if (!editor) return scene.charCount;
    return editor.storage.characterCount?.characters?.() ?? scene.charCount;
  }, [editor, scene.charCount, editor?.state.doc]);

  const readingMinutes = estimateReadingMinutes(liveWordCount);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Formatting & Distraction-Free Toolbar */}
      {!isFocusMode ? (
        <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2">
          {/* Formatting Controls */}
          <div className="flex flex-wrap items-center gap-0.5">
            <ToolbarButton
              label="Undo"
              onClick={() => editor?.chain().focus().undo().run()}
              disabled={!editor?.can().undo()}
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Redo"
              onClick={() => editor?.chain().focus().redo().run()}
              disabled={!editor?.can().redo()}
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>

            <span className="mx-1.5 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <ToolbarButton
              label="Bold"
              active={editor?.isActive('bold')}
              onClick={() => editor?.chain().focus().toggleBold().run()}
            >
              <Bold className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Italic"
              active={editor?.isActive('italic')}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Underline"
              active={editor?.isActive('underline')}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Strikethrough"
              active={editor?.isActive('strike')}
              onClick={() => editor?.chain().focus().toggleStrike().run()}
            >
              <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>

            <span className="mx-1.5 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <ToolbarButton
              label="Heading 1"
              active={editor?.isActive('heading', { level: 1 })}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            >
              <Heading1 className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Heading 2"
              active={editor?.isActive('heading', { level: 2 })}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              <Heading2 className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Blockquote"
              active={editor?.isActive('blockquote')}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            >
              <Quote className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>

            <span className="mx-1.5 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <ToolbarButton
              label="Align Left"
              active={editor?.isActive({ textAlign: 'left' })}
              onClick={() => editor?.chain().focus().setTextAlign('left').run()}
            >
              <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Align Center"
              active={editor?.isActive({ textAlign: 'center' })}
              onClick={() => editor?.chain().focus().setTextAlign('center').run()}
            >
              <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Align Right"
              active={editor?.isActive({ textAlign: 'right' })}
              onClick={() => editor?.chain().focus().setTextAlign('right').run()}
            >
              <AlignRight className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label="Justify"
              active={editor?.isActive({ textAlign: 'justify' })}
              onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
            >
              <AlignJustify className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>

            <span className="mx-1.5 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <button
              type="button"
              onClick={insertSceneBreak}
              title="Insert Scene Break (* * *)"
              className="rounded-md px-2 py-1 text-xs font-metrics text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              * * *
            </button>
          </div>

          {/* Right Writing Utilities */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenQuickReference}
              aria-label="Open Quick Reference Drawer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Reference</span>
            </button>

            <button
              type="button"
              onClick={onOpenFindReplace}
              aria-label="Find and Replace (Ctrl+F)"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Find</span>
            </button>

            <button
              type="button"
              onClick={() => setIsTypographyOpen((v) => !v)}
              aria-expanded={isTypographyOpen}
              aria-label="Canvas Typography Settings"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                isTypographyOpen
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Typography</span>
            </button>

            <button
              type="button"
              onClick={toggleParagraphFocus}
              aria-pressed={isParagraphFocus}
              aria-label="Paragraph Focus"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                isParagraphFocus
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Paragraph</span>
            </button>

            <button
              type="button"
              onClick={toggleTypewriterMode}
              aria-pressed={isTypewriterMode}
              aria-label="Typewriter Mode"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                isTypewriterMode
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Typewriter</span>
            </button>

            <button
              type="button"
              onClick={handleManualSnapshot}
              aria-label="Save Scene Snapshot (Ctrl+S)"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Snapshot</span>
            </button>

            <button
              type="button"
              onClick={toggleFocusMode}
              aria-label="Enter Focus Mode (Ctrl+Shift+F)"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Focus</span>
            </button>
          </div>

          {/* Inline Typography Popover */}
          {isTypographyOpen && (
            <div className="absolute right-3 top-full z-30 mt-1.5 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 shadow-xl space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Canvas Typography
                </span>
                <button
                  type="button"
                  onClick={() => setIsTypographyOpen(false)}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'serif', label: 'Lora' },
                    { id: 'sans', label: 'Inter' },
                    { id: 'mono', label: 'Mono' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEditorFontFamily(item.id)}
                    className={`rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                      editorFontFamily === item.id
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Font Size</span>
                  <span className="font-metrics">{editorFontSize}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={24}
                  step={1}
                  value={editorFontSize}
                  onChange={(e) => setEditorFontSize(Number(e.target.value))}
                  aria-label="Editor Font Size"
                  className="w-full accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Line Height</span>
                  <span className="font-metrics">{editorLineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={2.1}
                  step={0.05}
                  value={editorLineHeight}
                  onChange={(e) => setEditorLineHeight(Number(e.target.value))}
                  aria-label="Editor Line Height"
                  className="w-full accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Text Width</span>
                  <span className="font-metrics">{editorMaxWidth}ch</span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={85}
                  step={1}
                  value={editorMaxWidth}
                  onChange={(e) => setEditorMaxWidth(Number(e.target.value))}
                  aria-label="Editor Text Width"
                  className="w-full accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Minimal Focus Mode Exit Strip */
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)]/50 bg-[var(--bg-canvas)] px-6 py-2 opacity-75 hover:opacity-100 transition-opacity">
          <span className="text-xs text-[var(--text-muted)] truncate">
            Focus Mode · {scene.title}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  document.exitFullscreen().catch(() => {});
                }
                setFocusMode(false);
              }}
              className="rounded-md bg-[var(--bg-panel)] border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Exit Focus (Ctrl+Shift+F)
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Editor Writing Canvas */}
      <div
        ref={scrollContainerRef}
        className={`flex-1 overflow-y-auto bg-[var(--bg-canvas)] ${
          isTypewriterMode ? 'pb-[45vh]' : 'pb-16'
        }`}
      >
        <div
          className={`mx-auto px-6 sm:px-10 pt-10 space-y-6 ${
            isParagraphFocus ? 'aksara-paragraph-focus' : ''
          }`}
          style={{ maxWidth: `calc(${editorMaxWidth}ch + 5rem)` }}
        >
          <div className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span>{chapter?.title ?? project.title}</span>
              {scene.povName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>POV: {scene.povName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-metrics">
                {saveState === 'saving' ? 'Saving...' : 'Saved'}
              </span>
              {snapshotToast && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--accent-warm)]">{snapshotToast}</span>
                </>
              )}
            </div>

            <input
              type="text"
              value={scene.title}
              onChange={(e) => updateSceneFields(scene.id, { title: e.target.value })}
              aria-label="Scene title"
              className="w-full bg-transparent font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] focus:outline-none"
              placeholder="Scene title..."
            />
          </div>

          <div
            className="aksara-prose"
            style={{
              fontFamily: FONT_CSS_VAR[editorFontFamily],
              fontSize: `${editorFontSize}px`,
              lineHeight: editorLineHeight,
            }}
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* Bottom Live Word & Character Counter Strip */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2 text-[11px] font-metrics text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span>Scene: {liveWordCount.toLocaleString('en-US')} words</span>
          <span aria-hidden="true">·</span>
          <span>{liveCharCount.toLocaleString('en-US')} characters</span>
          <span aria-hidden="true">·</span>
          <span>~{readingMinutes} min read</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span>Chapter: {chapterWordCount.toLocaleString('en-US')} words</span>
          <span aria-hidden="true">·</span>
          <span>
            Book: {bookWordCount.toLocaleString('en-US')} /{' '}
            {project.targetWordCount.toLocaleString('en-US')} words
          </span>
        </div>
      </footer>
    </div>
  );
}

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({ label, active, disabled, onClick, children }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`rounded-md p-1.5 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default ${
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {children}
    </button>
  );
}
