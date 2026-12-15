import Dexie, { type Table } from 'dexie';
import { computeTextMetrics, stripHtmlToText } from '../utils/textStats';

export type SceneStatus = 'idea' | 'first_draft' | 'revision' | 'final';

export type LabelColorKey =
  | 'none'
  | 'indigo'
  | 'amber'
  | 'emerald'
  | 'rose'
  | 'sky'
  | 'slate';

export type CharacterRole = 'protagonist' | 'antagonist' | 'supporting' | 'minor';

export interface Project {
  id: string;
  title: string;
  author: string;
  genre: string;
  synopsis: string;
  targetWordCount: number;
  dailyWordTarget: number;
  coverColor: string;
  lastBackupAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Act {
  id: string;
  projectId: string;
  title: string;
  order: number;
  isTrashed: boolean;
  trashedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Chapter {
  id: string;
  projectId: string;
  actId: string | null;
  title: string;
  order: number;
  synopsis: string;
  isTrashed: boolean;
  trashedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Scene {
  id: string;
  projectId: string;
  chapterId: string;
  title: string;
  order: number;
  contentHtml: string;
  contentText: string;
  synopsis: string;
  authorNotes: string;
  status: SceneStatus;
  labelColor: LabelColorKey;
  povCharacterId: string | null;
  povName: string;
  wordCount: number;
  charCount: number;
  isTrashed: boolean;
  trashedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface ResearchNote {
  id: string;
  projectId: string;
  title: string;
  category: 'riset' | 'ide' | 'referensi' | 'kliping';
  contentHtml: string;
  contentText: string;
  order: number;
  isTrashed: boolean;
  trashedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface SceneSnapshot {
  id: string;
  projectId: string;
  sceneId: string;
  title: string;
  contentHtml: string;
  contentText: string;
  wordCount: number;
  createdAt: number;
}

export interface Character {
  id: string;
  projectId: string;
  name: string;
  role: CharacterRole;
  avatarDataUrl: string | null;
  physicalDescription: string;
  personality: string;
  conflict: string;
  notes: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface LocationItem {
  id: string;
  projectId: string;
  name: string;
  region: string;
  atmosphere: string;
  description: string;
  notes: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface TimelineEvent {
  id: string;
  projectId: string;
  title: string;
  dateLabel: string;
  eraOrAct: string;
  description: string;
  linkedSceneId: string | null;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface LoreEntry {
  id: string;
  projectId: string;
  title: string;
  category: 'aturan_dunia' | 'istilah' | 'item' | 'faksi' | 'lainnya';
  summary: string;
  details: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface DailyWritingStat {
  id: string; // `${projectId}_${date}`
  projectId: string;
  date: string; // YYYY-MM-DD
  wordsWritten: number;
  netWordsDelta: number;
  sessionMinutes: number;
  updatedAt: number;
}

export class AksaraDatabase extends Dexie {
  projects!: Table<Project, string>;
  acts!: Table<Act, string>;
  chapters!: Table<Chapter, string>;
  scenes!: Table<Scene, string>;
  researchNotes!: Table<ResearchNote, string>;
  snapshots!: Table<SceneSnapshot, string>;
  characters!: Table<Character, string>;
  locations!: Table<LocationItem, string>;
  timelineEvents!: Table<TimelineEvent, string>;
  loreEntries!: Table<LoreEntry, string>;
  writingStats!: Table<DailyWritingStat, string>;

  constructor() {
    super('aksara-novel-studio-db');

    this.version(1).stores({
      projects: 'id, updatedAt, createdAt, title',
      acts: 'id, projectId, [projectId+order], isTrashed',
      chapters: 'id, projectId, actId, [projectId+order], isTrashed',
      scenes: 'id, projectId, chapterId, [chapterId+order], [projectId+order], status, isTrashed, updatedAt',
      researchNotes: 'id, projectId, category, [projectId+order], isTrashed',
      snapshots: 'id, projectId, sceneId, [sceneId+createdAt], createdAt',
      characters: 'id, projectId, role, [projectId+order]',
      locations: 'id, projectId, [projectId+order]',
      timelineEvents: 'id, projectId, linkedSceneId, [projectId+order]',
      loreEntries: 'id, projectId, category, [projectId+order]',
      writingStats: 'id, projectId, date, [projectId+date]',
    });
  }
}

export const db = new AksaraDatabase();

export function createEntityId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface TableCountSummary {
  table: string;
  label: string;
  count: number;
}

export async function getDatabaseSummary(): Promise<TableCountSummary[]> {
  const [
    projects,
    acts,
    chapters,
    scenes,
    researchNotes,
    snapshots,
    characters,
    locations,
    timelineEvents,
    loreEntries,
    writingStats,
  ] = await Promise.all([
    db.projects.count(),
    db.acts.count(),
    db.chapters.count(),
    db.scenes.count(),
    db.researchNotes.count(),
    db.snapshots.count(),
    db.characters.count(),
    db.locations.count(),
    db.timelineEvents.count(),
    db.loreEntries.count(),
    db.writingStats.count(),
  ]);

  return [
    { table: 'projects', label: 'Novel Projects', count: projects },
    { table: 'acts', label: 'Parts / Acts', count: acts },
    { table: 'chapters', label: 'Chapters', count: chapters },
    { table: 'scenes', label: 'Scenes', count: scenes },
    { table: 'researchNotes', label: 'Research Folder', count: researchNotes },
    { table: 'snapshots', label: 'Snapshot History', count: snapshots },
    { table: 'characters', label: 'Characters', count: characters },
    { table: 'locations', label: 'Locations', count: locations },
    { table: 'timelineEvents', label: 'Story Timeline', count: timelineEvents },
    { table: 'loreEntries', label: 'Lore & World Rules', count: loreEntries },
    { table: 'writingStats', label: 'Daily Stats', count: writingStats },
  ];
}

/**
 * Seeds a sample English novel project in IndexedDB for quick exploration.
 */
export async function seedSampleProject(): Promise<Project> {
  const now = Date.now();
  const projectId = createEntityId();
  const chapterId = createEntityId();
  const sceneId = createEntityId();
  const characterId = createEntityId();

  const sampleHtml =
    '<p>A fine drizzle misted the old timber pier along the Strait when Nadia unclasped the leather-bound logbook she had discovered in her grandfather’s attic.</p><p>Pressed between yellowed pages lay an undated shipping chart and a single line inked in faded blue: <em>"Never trust a lighthouse that goes dark before dawn."</em></p>';
  const sampleText = stripHtmlToText(sampleHtml);
  const metrics = computeTextMetrics(sampleText);

  const project: Project = {
    id: projectId,
    title: 'Dusk at the Crimson Pier',
    author: 'Sample Author',
    genre: 'Literary Mystery',
    synopsis: 'An old maritime logbook leads Nadia to uncover the secret of a vanished lighthouse.',
    targetWordCount: 50000,
    dailyWordTarget: 1000,
    coverColor: '#7F5AF0',
    lastBackupAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction(
    'rw',
    [db.projects, db.chapters, db.scenes, db.characters],
    async () => {
      await db.projects.add(project);
      await db.chapters.add({
        id: chapterId,
        projectId,
        actId: null,
        title: 'Chapter 1: Logbook from the Attic',
        order: 0,
        synopsis: 'Nadia uncovers her grandfather’s leather logbook.',
        isTrashed: false,
        trashedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      await db.scenes.add({
        id: sceneId,
        projectId,
        chapterId,
        title: 'The Pier Under Drizzle',
        order: 0,
        contentHtml: sampleHtml,
        contentText: sampleText,
        synopsis: 'Opening scene on the old pier as rain begins to fall.',
        authorNotes: 'Emphasize the sound of the tide and the scent of aged paper.',
        status: 'first_draft',
        labelColor: 'indigo',
        povCharacterId: characterId,
        povName: 'Nadia Vance',
        wordCount: metrics.wordCount,
        charCount: metrics.charCount,
        isTrashed: false,
        trashedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      await db.characters.add({
        id: characterId,
        projectId,
        name: 'Nadia Vance',
        role: 'protagonist',
        avatarDataUrl: null,
        physicalDescription: '27 years old, wearing a dark navy rain slicker.',
        personality: 'Meticulous, stubborn, yet easily drawn into old memories.',
        conflict: 'Must choose between selling the family estate or uncovering its hidden past.',
        notes: 'Freelance maritime archivist.',
        order: 0,
        createdAt: now,
        updatedAt: now,
      });
    }
  );

  return project;
}

export async function clearAllDatabaseData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}
