import { useEffect, useMemo, useRef, useState } from 'react';
import { Command, CornerDownLeft, FileText, Search, X } from 'lucide-react';
import type { Chapter, ResearchNote, Scene } from '../../db/schema';

export interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  chapters: Chapter[];
  scenes: Scene[];
  researchNotes: ResearchNote[];
  actions: PaletteAction[];
  onSelectScene: (sceneId: string) => void;
  onSelectResearch: (noteId: string) => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  chapters,
  scenes,
  researchNotes,
  actions,
  onSelectScene,
  onSelectResearch,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const chapterMap = useMemo(() => {
    const map = new Map<string, string>();
    chapters.forEach((c) => map.set(c.id, c.title));
    return map;
  }, [chapters]);

  const items = useMemo<PaletteAction[]>(() => {
    const sceneItems: PaletteAction[] = scenes.map((sc) => ({
      id: `scene-${sc.id}`,
      group: 'Manuscript Scenes',
      label: sc.title,
      hint: `${chapterMap.get(sc.chapterId) ?? 'Chapter'} · ${sc.wordCount} words`,
      keywords: `${sc.synopsis} ${sc.povName}`,
      onSelect: () => onSelectScene(sc.id),
    }));

    const researchItems: PaletteAction[] = researchNotes.map((n) => ({
      id: `note-${n.id}`,
      group: 'Research Folder',
      label: n.title,
      hint:
        n.category === 'riset'
          ? 'Research'
          : n.category === 'ide'
            ? 'Raw Idea'
            : n.category === 'referensi'
              ? 'Reference'
              : 'Clipping',
      onSelect: () => onSelectResearch(n.id),
    }));

    const combined = [...actions, ...sceneItems, ...researchItems];
    const q = query.trim().toLowerCase();
    if (!q) return combined.slice(0, 18);

    return combined
      .filter((item) => {
        const hay = `${item.label} ${item.group} ${item.hint ?? ''} ${item.keywords ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 20);
  }, [actions, scenes, researchNotes, chapterMap, query, onSelectScene, onSelectResearch]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((idx) => (items.length ? (idx + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) => (items.length ? (idx - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="OTG Author App Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Type a command or scene name"
            placeholder="Jump to a scene, open Story Bible, export manuscript, or switch theme..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
              No commands or scenes match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.group === 'Manuscript Scenes' ? (
                      <FileText className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                    ) : (
                      <Command className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-primary)] truncate">{item.label}</p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {item.group}
                        {item.hint ? ` · ${item.hint}` : ''}
                      </p>
                    </div>
                  </div>

                  {selected && (
                    <CornerDownLeft className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
