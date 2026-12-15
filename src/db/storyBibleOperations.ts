import {
  createEntityId,
  db,
  type Character,
  type CharacterRole,
  type LocationItem,
  type LoreEntry,
  type TimelineEvent,
} from './schema';

export const CHARACTER_ROLE_LABELS: Record<CharacterRole, string> = {
  protagonist: 'Protagonist',
  antagonist: 'Antagonist',
  supporting: 'Supporting',
  minor: 'Minor',
};

export const LORE_CATEGORY_LABELS: Record<LoreEntry['category'], string> = {
  aturan_dunia: 'World Rules',
  istilah: 'Terms & Language',
  item: 'Artifacts & Items',
  faksi: 'Factions & Orgs',
  lainnya: 'Other',
};

// Characters
export async function createCharacter(
  projectId: string,
  initial?: Partial<Pick<Character, 'name' | 'role'>>
): Promise<Character> {
  const now = Date.now();
  const count = await db.characters.where('projectId').equals(projectId).count();
  const item: Character = {
    id: createEntityId(),
    projectId,
    name: initial?.name?.trim() || `New Character ${count + 1}`,
    role: initial?.role ?? 'supporting',
    avatarDataUrl: null,
    physicalDescription: '',
    personality: '',
    conflict: '',
    notes: '',
    order: count,
    createdAt: now,
    updatedAt: now,
  };
  await db.characters.add(item);
  await db.projects.update(projectId, { updatedAt: now });
  return item;
}

export async function updateCharacter(
  characterId: string,
  patch: Partial<
    Pick<
      Character,
      | 'name'
      | 'role'
      | 'avatarDataUrl'
      | 'physicalDescription'
      | 'personality'
      | 'conflict'
      | 'notes'
      | 'order'
    >
  >
): Promise<void> {
  const existing = await db.characters.get(characterId);
  if (!existing) return;
  const now = Date.now();
  await db.characters.update(characterId, { ...patch, updatedAt: now });
  await db.projects.update(existing.projectId, { updatedAt: now });
}

export async function deleteCharacter(characterId: string): Promise<void> {
  const existing = await db.characters.get(characterId);
  if (!existing) return;
  await db.characters.delete(characterId);
  await db.projects.update(existing.projectId, { updatedAt: Date.now() });
}

// Locations
export async function createLocation(
  projectId: string,
  initial?: Partial<Pick<LocationItem, 'name' | 'region'>>
): Promise<LocationItem> {
  const now = Date.now();
  const count = await db.locations.where('projectId').equals(projectId).count();
  const item: LocationItem = {
    id: createEntityId(),
    projectId,
    name: initial?.name?.trim() || `New Location ${count + 1}`,
    region: initial?.region?.trim() || '',
    atmosphere: '',
    description: '',
    notes: '',
    order: count,
    createdAt: now,
    updatedAt: now,
  };
  await db.locations.add(item);
  await db.projects.update(projectId, { updatedAt: now });
  return item;
}

export async function updateLocation(
  locationId: string,
  patch: Partial<Pick<LocationItem, 'name' | 'region' | 'atmosphere' | 'description' | 'notes' | 'order'>>
): Promise<void> {
  const existing = await db.locations.get(locationId);
  if (!existing) return;
  const now = Date.now();
  await db.locations.update(locationId, { ...patch, updatedAt: now });
  await db.projects.update(existing.projectId, { updatedAt: now });
}

export async function deleteLocation(locationId: string): Promise<void> {
  const existing = await db.locations.get(locationId);
  if (!existing) return;
  await db.locations.delete(locationId);
  await db.projects.update(existing.projectId, { updatedAt: Date.now() });
}

// Timeline Events
export async function createTimelineEvent(
  projectId: string,
  initial?: Partial<Pick<TimelineEvent, 'title' | 'dateLabel'>>
): Promise<TimelineEvent> {
  const now = Date.now();
  const count = await db.timelineEvents.where('projectId').equals(projectId).count();
  const item: TimelineEvent = {
    id: createEntityId(),
    projectId,
    title: initial?.title?.trim() || `Event ${count + 1}`,
    dateLabel: initial?.dateLabel?.trim() || '',
    eraOrAct: '',
    description: '',
    linkedSceneId: null,
    order: count,
    createdAt: now,
    updatedAt: now,
  };
  await db.timelineEvents.add(item);
  await db.projects.update(projectId, { updatedAt: now });
  return item;
}

export async function updateTimelineEvent(
  eventId: string,
  patch: Partial<
    Pick<
      TimelineEvent,
      'title' | 'dateLabel' | 'eraOrAct' | 'description' | 'linkedSceneId' | 'order'
    >
  >
): Promise<void> {
  const existing = await db.timelineEvents.get(eventId);
  if (!existing) return;
  const now = Date.now();
  await db.timelineEvents.update(eventId, { ...patch, updatedAt: now });
  await db.projects.update(existing.projectId, { updatedAt: now });
}

export async function deleteTimelineEvent(eventId: string): Promise<void> {
  const existing = await db.timelineEvents.get(eventId);
  if (!existing) return;
  await db.timelineEvents.delete(eventId);
  await db.projects.update(existing.projectId, { updatedAt: Date.now() });
}

// Lore Entries
export async function createLoreEntry(
  projectId: string,
  initial?: Partial<Pick<LoreEntry, 'title' | 'category'>>
): Promise<LoreEntry> {
  const now = Date.now();
  const count = await db.loreEntries.where('projectId').equals(projectId).count();
  const item: LoreEntry = {
    id: createEntityId(),
    projectId,
    title: initial?.title?.trim() || `World Entry ${count + 1}`,
    category: initial?.category ?? 'aturan_dunia',
    summary: '',
    details: '',
    order: count,
    createdAt: now,
    updatedAt: now,
  };
  await db.loreEntries.add(item);
  await db.projects.update(projectId, { updatedAt: now });
  return item;
}

export async function updateLoreEntry(
  entryId: string,
  patch: Partial<Pick<LoreEntry, 'title' | 'category' | 'summary' | 'details' | 'order'>>
): Promise<void> {
  const existing = await db.loreEntries.get(entryId);
  if (!existing) return;
  const now = Date.now();
  await db.loreEntries.update(entryId, { ...patch, updatedAt: now });
  await db.projects.update(existing.projectId, { updatedAt: now });
}

export async function deleteLoreEntry(entryId: string): Promise<void> {
  const existing = await db.loreEntries.get(entryId);
  if (!existing) return;
  await db.loreEntries.delete(entryId);
  await db.projects.update(existing.projectId, { updatedAt: Date.now() });
}
