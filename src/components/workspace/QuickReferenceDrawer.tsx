import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookMarked, ExternalLink, Search, X } from 'lucide-react';
import { db } from '../../db/schema';
import { CHARACTER_ROLE_LABELS, LORE_CATEGORY_LABELS } from '../../db/storyBibleOperations';
import { useWorkspaceStore, type StoryBibleTab } from '../../store/useWorkspaceStore';

interface QuickReferenceDrawerProps {
  projectId: string;
  isOpen: boolean;
  onClose: () => void;
}

type RefFilter = 'all' | StoryBibleTab | 'research';

export function QuickReferenceDrawer({ projectId, isOpen, onClose }: QuickReferenceDrawerProps) {
  const { setStoryBibleTab } = useWorkspaceStore();
  const [filter, setFilter] = useState<RefFilter>('all');
  const [query, setQuery] = useState('');

  const characters = useLiveQuery(
    () => db.characters.where('projectId').equals(projectId).sortBy('order'),
    [projectId],
    []
  );
  const locations = useLiveQuery(
    () => db.locations.where('projectId').equals(projectId).sortBy('order'),
    [projectId],
    []
  );
  const timelineEvents = useLiveQuery(
    () => db.timelineEvents.where('projectId').equals(projectId).sortBy('order'),
    [projectId],
    []
  );
  const loreEntries = useLiveQuery(
    () => db.loreEntries.where('projectId').equals(projectId).sortBy('order'),
    [projectId],
    []
  );
  const researchNotes = useLiveQuery(
    () =>
      db.researchNotes
        .where('projectId')
        .equals(projectId)
        .filter((n) => !n.isTrashed)
        .sortBy('order'),
    [projectId],
    []
  );

  const q = query.trim().toLowerCase();

  const matchingChars = useMemo(
    () =>
      filter === 'all' || filter === 'characters'
        ? characters.filter(
            (c) =>
              !q ||
              c.name.toLowerCase().includes(q) ||
              c.physicalDescription.toLowerCase().includes(q) ||
              c.personality.toLowerCase().includes(q) ||
              c.notes.toLowerCase().includes(q)
          )
        : [],
    [characters, filter, q]
  );

  const matchingLocs = useMemo(
    () =>
      filter === 'all' || filter === 'locations'
        ? locations.filter(
            (l) =>
              !q ||
              l.name.toLowerCase().includes(q) ||
              l.region.toLowerCase().includes(q) ||
              l.atmosphere.toLowerCase().includes(q) ||
              l.description.toLowerCase().includes(q)
          )
        : [],
    [locations, filter, q]
  );

  const matchingTimeline = useMemo(
    () =>
      filter === 'all' || filter === 'timeline'
        ? timelineEvents.filter(
            (t) =>
              !q ||
              t.title.toLowerCase().includes(q) ||
              t.dateLabel.toLowerCase().includes(q) ||
              t.description.toLowerCase().includes(q)
          )
        : [],
    [timelineEvents, filter, q]
  );

  const matchingLore = useMemo(
    () =>
      filter === 'all' || filter === 'lore'
        ? loreEntries.filter(
            (l) =>
              !q ||
              l.title.toLowerCase().includes(q) ||
              l.summary.toLowerCase().includes(q) ||
              l.details.toLowerCase().includes(q)
          )
        : [],
    [loreEntries, filter, q]
  );

  const matchingNotes = useMemo(
    () =>
      filter === 'all' || filter === 'research'
        ? researchNotes.filter(
            (n) =>
              !q ||
              n.title.toLowerCase().includes(q) ||
              n.contentText.toLowerCase().includes(q)
          )
        : [],
    [researchNotes, filter, q]
  );

  if (!isOpen) return null;

  const totalCount =
    matchingChars.length +
    matchingLocs.length +
    matchingTimeline.length +
    matchingLore.length +
    matchingNotes.length;

  const filterButtons: Array<{ id: RefFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'characters', label: 'Characters' },
    { id: 'locations', label: 'Locations' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'lore', label: 'Lore' },
    { id: 'research', label: 'Research' },
  ];

  return (
    <aside
      aria-label="Story Bible Quick Reference Drawer"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <BookMarked className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-[var(--text-primary)]">Quick Reference</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Quick Reference"
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="border-b border-[var(--border-subtle)] p-3 space-y-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search quick reference"
            placeholder="Search characters, locations, lore, or research..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === btn.id
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {totalCount === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center space-y-2">
            <p className="text-xs text-[var(--text-secondary)]">
              No matching references found.
            </p>
            <button
              type="button"
              onClick={() => {
                setStoryBibleTab('characters');
                onClose();
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              <span>Open Story Bible</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            {matchingChars.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>Characters ({matchingChars.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStoryBibleTab('characters');
                      onClose();
                    }}
                    className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {matchingChars.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1.5"
                  >
                    <div className="flex items-center gap-2.5">
                      {c.avatarDataUrl && (
                        <img
                          src={c.avatarDataUrl}
                          alt={c.name}
                          className="h-8 w-8 rounded-md object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {CHARACTER_ROLE_LABELS[c.role]}
                        </p>
                      </div>
                    </div>
                    {(c.physicalDescription || c.personality) && (
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        {c.physicalDescription || c.personality}
                      </p>
                    )}
                    {c.conflict && (
                      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                        Conflict: {c.conflict}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}

            {matchingLocs.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>Locations ({matchingLocs.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStoryBibleTab('locations');
                      onClose();
                    }}
                    className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {matchingLocs.map((l) => (
                  <div
                    key={l.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1"
                  >
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {l.name}
                      {l.region ? ` · ${l.region}` : ''}
                    </p>
                    {(l.atmosphere || l.description) && (
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        {l.atmosphere || l.description}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}

            {matchingTimeline.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>Timeline ({matchingTimeline.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStoryBibleTab('timeline');
                      onClose();
                    }}
                    className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {matchingTimeline.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1"
                  >
                    <p className="text-[11px] font-metrics text-[var(--accent-warm)]">
                      {t.dateLabel || 'No date'}
                    </p>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{t.title}</p>
                    {t.description && (
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        {t.description}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}

            {matchingLore.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>Lore & World ({matchingLore.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStoryBibleTab('lore');
                      onClose();
                    }}
                    className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {matchingLore.map((l) => (
                  <div
                    key={l.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1"
                  >
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {LORE_CATEGORY_LABELS[l.category]}
                    </p>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{l.title}</p>
                    {(l.summary || l.details) && (
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        {l.summary || l.details}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}

            {matchingNotes.length > 0 && (
              <section className="space-y-2">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Research Notes ({matchingNotes.length})
                </p>
                {matchingNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1"
                  >
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{n.title}</p>
                    {n.contentText && (
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-3 leading-relaxed">
                        {n.contentText}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
