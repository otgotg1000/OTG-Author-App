import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import { importJsonBackupProject } from './binderOperations';
import { db, type Project } from './schema';
import {
  buildProjectBackupPayload,
  saveBackupFileToComputer,
} from './storage';
import { compileToMarkdown, sanitizeFilename } from '../utils/exportManuscript';

async function collectProjectBundle(projectId: string) {
  const project = await db.projects.get(projectId);
  if (!project) {
    throw new Error('Project not found in IndexedDB.');
  }

  const [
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
    db.acts.where('projectId').equals(projectId).toArray(),
    db.chapters.where('projectId').equals(projectId).toArray(),
    db.scenes.where('projectId').equals(projectId).toArray(),
    db.researchNotes.where('projectId').equals(projectId).toArray(),
    db.snapshots.where('projectId').equals(projectId).toArray(),
    db.characters.where('projectId').equals(projectId).toArray(),
    db.locations.where('projectId').equals(projectId).toArray(),
    db.timelineEvents.where('projectId').equals(projectId).toArray(),
    db.loreEntries.where('projectId').equals(projectId).toArray(),
    db.writingStats.where('projectId').equals(projectId).toArray(),
  ]);

  return {
    project,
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
  };
}

export async function exportProjectAsJsonBackup(
  projectId: string
): Promise<'file-system-api' | 'blob-download' | 'cancelled'> {
  const bundle = await collectProjectBundle(projectId);
  const payload = buildProjectBackupPayload(bundle.project, bundle);
  const jsonContent = JSON.stringify(payload, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(bundle.project.title)}-backup-${dateStamp}.json`;

  const result = await saveBackupFileToComputer(filename, jsonContent);
  if (result !== 'cancelled') {
    await db.projects.update(projectId, { lastBackupAt: Date.now() });
  }
  return result;
}

export async function exportProjectAsZipBackup(projectId: string): Promise<string> {
  const bundle = await collectProjectBundle(projectId);
  const payload = buildProjectBackupPayload(bundle.project, bundle);
  const zip = new JSZip();

  zip.file('otg-author-project.json', JSON.stringify(payload, null, 2));

  const activeChapterIds = bundle.chapters
    .filter((c) => !c.isTrashed)
    .sort((a, b) => a.order - b.order)
    .map((c) => c.id);

  const markdownCopy = compileToMarkdown(bundle.project, bundle.chapters, bundle.scenes, {
    includedChapterIds: activeChapterIds,
    includeTitlePage: true,
    includeChapterTitles: true,
    autoNumberChapters: false,
    sceneBreakSeparator: '* * *',
    pageSize: 'a5',
  });
  zip.file('manuscript.md', markdownCopy);

  // Include character portrait assets cleanly
  for (const character of bundle.characters) {
    if (character.avatarDataUrl && character.avatarDataUrl.startsWith('data:image/')) {
      const match = character.avatarDataUrl.match(/^data:image\/([a-z0-9+]+);base64,(.+)$/i);
      if (match) {
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const safeChar = sanitizeFilename(character.name || character.id);
        zip.file(`assets/character-${safeChar}.${ext}`, match[2], { base64: true });
      }
    }
  }

  zip.file(
    'README.txt',
    `OTG Author App Backup Archive\nTitle: ${bundle.project.title}\nAuthor: ${bundle.project.author}\nExported at: ${new Date().toLocaleString('en-US')}\n\nRe-import this .zip archive or otg-author-project.json from the OTG Author App Dashboard to restore all chapters, scenes, snapshots, and Story Bible entries.\n`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(bundle.project.title)}-backup-${dateStamp}.zip`;
  saveAs(blob, filename);
  await db.projects.update(projectId, { lastBackupAt: Date.now() });
  return filename;
}

export async function importBackupArchiveOrJson(file: File): Promise<Project> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const projectJsonFile =
      zip.file('otg-author-project.json') ??
      zip.file('aksara-project.json') ??
      Object.values(zip.files).find((entry) => !entry.dir && entry.name.endsWith('.json'));

    if (!projectJsonFile) {
      throw new Error('The ZIP archive does not contain a valid otg-author-project.json file.');
    }
    const rawJson = await projectJsonFile.async('string');
    return importJsonBackupProject(rawJson);
  }

  const text = await file.text();
  return importJsonBackupProject(text);
}
