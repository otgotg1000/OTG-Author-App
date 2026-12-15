import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowUpRight,
  Clock,
  ImagePlus,
  MapPin,
  Plus,
  ScrollText,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db, type CharacterRole, type LoreEntry, type Project, type Scene } from '../../db/schema';
import {
  CHARACTER_ROLE_LABELS,
  createCharacter,
  createLocation,
  createLoreEntry,
  createTimelineEvent,
  deleteCharacter,
  deleteLocation,
  deleteLoreEntry,
  deleteTimelineEvent,
  LORE_CATEGORY_LABELS,
  updateCharacter,
  updateLocation,
  updateLoreEntry,
  updateTimelineEvent,
} from '../../db/storyBibleOperations';
import { useWorkspaceStore, type StoryBibleTab } from '../../store/useWorkspaceStore';
import { compressImageFileToDataUrl } from '../../utils/imageCompression';

interface StoryBibleViewProps {
  project: Project;
  scenes: Scene[];
  onOpenScene: (sceneId: string) => void;
}

const TABS: Array<{ id: StoryBibleTab; label: string; icon: typeof Users }> = [
  { id: 'characters', label: 'Characters', icon: Users },
  { id: 'locations', label: 'Locations', icon: MapPin },
  { id: 'timeline', label: 'Timeline', icon: Clock },
  { id: 'lore', label: 'Lore & World', icon: ScrollText },
];

export function StoryBibleView({ project, scenes, onOpenScene }: StoryBibleViewProps) {
  const { storyBibleTab, setStoryBibleTab } = useWorkspaceStore();

  const characters = useLiveQuery(
    () => db.characters.where('projectId').equals(project.id).sortBy('order'),
    [project.id],
    []
  );
  const locations = useLiveQuery(
    () => db.locations.where('projectId').equals(project.id).sortBy('order'),
    [project.id],
    []
  );
  const timelineEvents = useLiveQuery(
    () => db.timelineEvents.where('projectId').equals(project.id).sortBy('order'),
    [project.id],
    []
  );
  const loreEntries = useLiveQuery(
    () => db.loreEntries.where('projectId').equals(project.id).sortBy('order'),
    [project.id],
    []
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const pendingCreatedIdRef = useRef<string | null>(null);

  const q = searchQuery.trim().toLowerCase();

  const filteredCharacters = useMemo(
    () =>
      characters.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.personality.toLowerCase().includes(q) ||
          c.notes.toLowerCase().includes(q)
      ),
    [characters, q]
  );

  const filteredLocations = useMemo(
    () =>
      locations.filter(
        (l) =>
          !q ||
          l.name.toLowerCase().includes(q) ||
          l.region.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q)
      ),
    [locations, q]
  );

  const filteredTimeline = useMemo(
    () =>
      timelineEvents.filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.dateLabel.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
      ),
    [timelineEvents, q]
  );

  const filteredLore = useMemo(
    () =>
      loreEntries.filter(
        (l) =>
          !q ||
          l.title.toLowerCase().includes(q) ||
          l.summary.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q)
      ),
    [loreEntries, q]
  );

  // Auto-select first item in active tab when selection doesn't match (preserving newly created ID)
  useEffect(() => {
    setConfirmDeleteId(null);
    setUploadError(null);
    const activeItems =
      storyBibleTab === 'characters'
        ? filteredCharacters
        : storyBibleTab === 'locations'
          ? filteredLocations
          : storyBibleTab === 'timeline'
            ? filteredTimeline
            : filteredLore;

    if (pendingCreatedIdRef.current) {
      if (activeItems.some((item) => item.id === pendingCreatedIdRef.current)) {
        setSelectedId(pendingCreatedIdRef.current);
        pendingCreatedIdRef.current = null;
      }
      return;
    }

    if (!activeItems.some((item) => item.id === selectedId)) {
      setSelectedId(activeItems[0]?.id ?? null);
    }
  }, [
    storyBibleTab,
    selectedId,
    filteredCharacters,
    filteredLocations,
    filteredTimeline,
    filteredLore,
  ]);

  const handleAddEntry = async () => {
    setConfirmDeleteId(null);
    if (storyBibleTab === 'characters') {
      const created = await createCharacter(project.id);
      pendingCreatedIdRef.current = created.id;
      setSelectedId(created.id);
    } else if (storyBibleTab === 'locations') {
      const created = await createLocation(project.id);
      pendingCreatedIdRef.current = created.id;
      setSelectedId(created.id);
    } else if (storyBibleTab === 'timeline') {
      const created = await createTimelineEvent(project.id);
      pendingCreatedIdRef.current = created.id;
      setSelectedId(created.id);
    } else {
      const created = await createLoreEntry(project.id);
      pendingCreatedIdRef.current = created.id;
      setSelectedId(created.id);
    }
  };

  const handleAvatarUpload = async (characterId: string, file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 320, 0.82);
      await updateCharacter(characterId, { avatarDataUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to process character portrait.');
    }
  };

  const selectedCharacter =
    storyBibleTab === 'characters'
      ? filteredCharacters.find((c) => c.id === selectedId) ?? null
      : null;
  const selectedLocation =
    storyBibleTab === 'locations'
      ? filteredLocations.find((l) => l.id === selectedId) ?? null
      : null;
  const selectedEvent =
    storyBibleTab === 'timeline'
      ? filteredTimeline.find((t) => t.id === selectedId) ?? null
      : null;
  const selectedLore =
    storyBibleTab === 'lore' ? filteredLore.find((l) => l.id === selectedId) ?? null : null;

  const sceneTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    scenes.forEach((s) => map.set(s.id, s.title));
    return map;
  }, [scenes]);

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        {/* Header & Sub-Tabs */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div className="space-y-1">
            <h1 className="font-editorial text-2xl font-semibold text-[var(--text-primary)]">
              Story Bible
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Local encyclopedia for your characters, settings, timeline, and world rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav
              aria-label="Story Bible Categories"
              className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-1"
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = storyBibleTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStoryBibleTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-foreground)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={handleAddEntry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {storyBibleTab === 'characters'
                  ? 'New Character'
                  : storyBibleTab === 'locations'
                    ? 'New Location'
                    : storyBibleTab === 'timeline'
                      ? 'New Event'
                      : 'New Lore Entry'}
              </span>
            </button>
          </div>
        </div>

        {/* Master-Detail Split */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Master List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search Story Bible"
                placeholder="Filter list..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              {storyBibleTab === 'characters' &&
                (filteredCharacters.length === 0 ? (
                  <EmptyListNotice label="No characters yet. Click New Character to begin." />
                ) : (
                  filteredCharacters.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedId(ch.id)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        selectedCharacter?.id === ch.id
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {ch.avatarDataUrl ? (
                        <img
                          src={ch.avatarDataUrl}
                          alt={ch.name}
                          className="h-10 w-10 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-secondary)] shrink-0 border border-[var(--border-subtle)]">
                          {ch.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                          {ch.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {CHARACTER_ROLE_LABELS[ch.role]}
                        </p>
                      </div>
                    </button>
                  ))
                ))}

              {storyBibleTab === 'locations' &&
                (filteredLocations.length === 0 ? (
                  <EmptyListNotice label="No locations saved yet." />
                ) : (
                  filteredLocations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => setSelectedId(loc.id)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer space-y-0.5 ${
                        selectedLocation?.id === loc.id
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                        {loc.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {loc.region || 'Region not specified'}
                      </p>
                    </button>
                  ))
                ))}

              {storyBibleTab === 'timeline' &&
                (filteredTimeline.length === 0 ? (
                  <EmptyListNotice label="No timeline events yet." />
                ) : (
                  filteredTimeline.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedId(ev.id)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer space-y-0.5 ${
                        selectedEvent?.id === ev.id
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <p className="text-[11px] font-metrics text-[var(--accent-warm)] truncate">
                        {ev.dateLabel || 'Date not set'}
                      </p>
                      <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                        {ev.title}
                      </p>
                    </button>
                  ))
                ))}

              {storyBibleTab === 'lore' &&
                (filteredLore.length === 0 ? (
                  <EmptyListNotice label="No lore or world-building entries yet." />
                ) : (
                  filteredLore.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelectedId(entry.id)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer space-y-0.5 ${
                        selectedLore?.id === entry.id
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {LORE_CATEGORY_LABELS[entry.category]}
                      </p>
                      <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                        {entry.title}
                      </p>
                    </button>
                  ))
                ))}
            </div>
          </div>

          {/* Right Detail Editor */}
          <div className="lg:col-span-8">
            {selectedCharacter && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
                  <div className="flex items-center gap-4">
                    {selectedCharacter.avatarDataUrl ? (
                      <div className="relative">
                        <img
                          src={selectedCharacter.avatarDataUrl}
                          alt={selectedCharacter.name}
                          className="h-20 w-20 rounded-xl object-cover border border-[var(--border-subtle)]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCharacter(selectedCharacter.id, { avatarDataUrl: null })
                          }
                          aria-label="Remove character portrait"
                          className="absolute -right-2 -top-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] text-lg font-semibold text-[var(--text-muted)]">
                        {selectedCharacter.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          handleAvatarUpload(selectedCharacter.id, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="sr-only"
                        aria-label="Upload character portrait"
                      />
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {selectedCharacter.avatarDataUrl ? 'Change Portrait' : 'Upload Portrait'}
                        </span>
                      </button>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Automatically compressed and stored offline in your browser.
                      </p>
                      {uploadError && (
                        <p className="text-[11px] text-[var(--status-danger)]">{uploadError}</p>
                      )}
                    </div>
                  </div>

                  <DeleteControl
                    isConfirming={confirmDeleteId === selectedCharacter.id}
                    onRequest={() => setConfirmDeleteId(selectedCharacter.id)}
                    onCancel={() => setConfirmDeleteId(null)}
                    onConfirm={async () => {
                      await deleteCharacter(selectedCharacter.id);
                      setConfirmDeleteId(null);
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FieldInput
                    id="char-name"
                    label="Character Name"
                    value={selectedCharacter.name}
                    onChange={(val) => updateCharacter(selectedCharacter.id, { name: val })}
                  />
                  <div className="space-y-1.5">
                    <label
                      htmlFor="char-role"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Story Role
                    </label>
                    <select
                      id="char-role"
                      value={selectedCharacter.role}
                      onChange={(e) =>
                        updateCharacter(selectedCharacter.id, {
                          role: e.target.value as CharacterRole,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
                    >
                      {Object.entries(CHARACTER_ROLE_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <FieldTextarea
                  id="char-physical"
                  label="Physical Traits & Appearance"
                  value={selectedCharacter.physicalDescription}
                  placeholder="Age, build, clothing style, distinguishing features..."
                  onChange={(val) =>
                    updateCharacter(selectedCharacter.id, { physicalDescription: val })
                  }
                />

                <FieldTextarea
                  id="char-personality"
                  label="Traits & Personality"
                  value={selectedCharacter.personality}
                  placeholder="Strengths, flaws, speech habits..."
                  onChange={(val) => updateCharacter(selectedCharacter.id, { personality: val })}
                />

                <FieldTextarea
                  id="char-conflict"
                  label="Internal / External Conflict"
                  value={selectedCharacter.conflict}
                  placeholder="Primary goal, greatest fear, and key obstacles..."
                  onChange={(val) => updateCharacter(selectedCharacter.id, { conflict: val })}
                />

                <FieldTextarea
                  id="char-notes"
                  label="Additional Notes"
                  value={selectedCharacter.notes}
                  placeholder="Family background, relationships with other characters, or character arc..."
                  onChange={(val) => updateCharacter(selectedCharacter.id, { notes: val })}
                />
              </div>
            )}

            {selectedLocation && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                  <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
                    Location Details
                  </h2>
                  <DeleteControl
                    isConfirming={confirmDeleteId === selectedLocation.id}
                    onRequest={() => setConfirmDeleteId(selectedLocation.id)}
                    onCancel={() => setConfirmDeleteId(null)}
                    onConfirm={async () => {
                      await deleteLocation(selectedLocation.id);
                      setConfirmDeleteId(null);
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FieldInput
                    id="loc-name"
                    label="Location Name"
                    value={selectedLocation.name}
                    onChange={(val) => updateLocation(selectedLocation.id, { name: val })}
                  />
                  <FieldInput
                    id="loc-region"
                    label="Region / World"
                    value={selectedLocation.region}
                    placeholder="e.g., Harbor District, Old Quarter..."
                    onChange={(val) => updateLocation(selectedLocation.id, { region: val })}
                  />
                </div>

                <FieldInput
                  id="loc-atmosphere"
                  label="Atmosphere & Sensory Details"
                  value={selectedLocation.atmosphere}
                  placeholder="Salt air, dim lantern glow, creaking floorboards..."
                  onChange={(val) => updateLocation(selectedLocation.id, { atmosphere: val })}
                />

                <FieldTextarea
                  id="loc-desc"
                  label="Location Description"
                  value={selectedLocation.description}
                  placeholder="Layout, architecture, brief history of this place..."
                  onChange={(val) => updateLocation(selectedLocation.id, { description: val })}
                />

                <FieldTextarea
                  id="loc-notes"
                  label="Author Notes"
                  value={selectedLocation.notes}
                  placeholder="Continuity details to keep in mind when scenes take place here..."
                  onChange={(val) => updateLocation(selectedLocation.id, { notes: val })}
                />
              </div>
            )}

            {selectedEvent && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                  <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
                    Timeline Event Details
                  </h2>
                  <DeleteControl
                    isConfirming={confirmDeleteId === selectedEvent.id}
                    onRequest={() => setConfirmDeleteId(selectedEvent.id)}
                    onCancel={() => setConfirmDeleteId(null)}
                    onConfirm={async () => {
                      await deleteTimelineEvent(selectedEvent.id);
                      setConfirmDeleteId(null);
                    }}
                  />
                </div>

                <FieldInput
                  id="ev-title"
                  label="Event Title"
                  value={selectedEvent.title}
                  onChange={(val) => updateTimelineEvent(selectedEvent.id, { title: val })}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FieldInput
                    id="ev-date"
                    label="Time Marker / Date"
                    value={selectedEvent.dateLabel}
                    placeholder="e.g., Day 3, Rainy Season 1998..."
                    onChange={(val) => updateTimelineEvent(selectedEvent.id, { dateLabel: val })}
                  />
                  <FieldInput
                    id="ev-era"
                    label="Act / Era"
                    value={selectedEvent.eraOrAct}
                    placeholder="e.g., Part I · The Past..."
                    onChange={(val) => updateTimelineEvent(selectedEvent.id, { eraOrAct: val })}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="ev-scene"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Linked Scene (Optional)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      id="ev-scene"
                      value={selectedEvent.linkedSceneId ?? ''}
                      onChange={(e) =>
                        updateTimelineEvent(selectedEvent.id, {
                          linkedSceneId: e.target.value || null,
                        })
                      }
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
                    >
                      <option value="">Not linked to a scene</option>
                      {scenes.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.title}
                        </option>
                      ))}
                    </select>

                    {selectedEvent.linkedSceneId && sceneTitleMap.has(selectedEvent.linkedSceneId) && (
                      <button
                        type="button"
                        onClick={() => onOpenScene(selectedEvent.linkedSceneId!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Open Scene</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <FieldTextarea
                  id="ev-desc"
                  label="Event Description"
                  value={selectedEvent.description}
                  placeholder="What happened, who was involved, and how it impacts the plot..."
                  onChange={(val) => updateTimelineEvent(selectedEvent.id, { description: val })}
                />
              </div>
            )}

            {selectedLore && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                  <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
                    Lore & World Rules Details
                  </h2>
                  <DeleteControl
                    isConfirming={confirmDeleteId === selectedLore.id}
                    onRequest={() => setConfirmDeleteId(selectedLore.id)}
                    onCancel={() => setConfirmDeleteId(null)}
                    onConfirm={async () => {
                      await deleteLoreEntry(selectedLore.id);
                      setConfirmDeleteId(null);
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FieldInput
                    id="lore-title"
                    label="Entry Title"
                    value={selectedLore.title}
                    onChange={(val) => updateLoreEntry(selectedLore.id, { title: val })}
                  />
                  <div className="space-y-1.5">
                    <label
                      htmlFor="lore-category"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Category
                    </label>
                    <select
                      id="lore-category"
                      value={selectedLore.category}
                      onChange={(e) =>
                        updateLoreEntry(selectedLore.id, {
                          category: e.target.value as LoreEntry['category'],
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
                    >
                      {Object.entries(LORE_CATEGORY_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <FieldInput
                  id="lore-summary"
                  label="Quick Summary"
                  value={selectedLore.summary}
                  placeholder="One concise sentence for quick reference..."
                  onChange={(val) => updateLoreEntry(selectedLore.id, { summary: val })}
                />

                <FieldTextarea
                  id="lore-details"
                  label="Full Explanation"
                  value={selectedLore.details}
                  placeholder="Rules, limits, history, or special terminology..."
                  onChange={(val) => updateLoreEntry(selectedLore.id, { details: val })}
                />
              </div>
            )}

            {!selectedCharacter && !selectedLocation && !selectedEvent && !selectedLore && (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-panel)]/60 p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No entries in this category yet
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Add a new entry to store character profiles, settings, timeline events, or world
                  rules locally.
                </p>
                <button
                  type="button"
                  onClick={handleAddEntry}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-medium text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add First Entry</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyListNotice({ label }: { label: string }) {
  return (
    <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)] leading-relaxed">
      {label}
    </p>
  );
}

function FieldInput({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
      />
    </div>
  );
}

function FieldTextarea({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none resize-y"
      />
    </div>
  );
}

function DeleteControl({
  isConfirming,
  onRequest,
  onCancel,
  onConfirm,
}: {
  isConfirming: boolean;
  onRequest: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (isConfirming) {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-lg bg-[var(--status-danger)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
        >
          Confirm Delete
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onRequest}
      aria-label="Delete this entry"
      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)] cursor-pointer"
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Delete</span>
    </button>
  );
}
