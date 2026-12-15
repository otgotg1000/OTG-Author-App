import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  compileToDocxBlob,
  compileToEpubBlob,
  compileToMarkdown,
  compileToPdfBlob,
  compileToPlainText,
  parseHtmlToManuscriptBlocks,
  type CompileOptions,
} from './exportManuscript';
import type { Chapter, Project, Scene } from '../db/schema';

const sampleProject: Project = {
  id: 'proj-1',
  title: 'Dusk at the Crimson Pier',
  author: 'Nadia Vance',
  genre: 'Mystery',
  synopsis: 'Secrets of the old lighthouse.',
  targetWordCount: 50000,
  dailyWordTarget: 1000,
  coverColor: '#7F5AF0',
  lastBackupAt: null,
  createdAt: 1,
  updatedAt: 1,
};

const sampleChapters: Chapter[] = [
  {
    id: 'ch-1',
    projectId: 'proj-1',
    actId: null,
    title: 'First Encounter',
    order: 0,
    synopsis: '',
    isTrashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'ch-2',
    projectId: 'proj-1',
    actId: null,
    title: 'Backup Chapter',
    order: 1,
    synopsis: '',
    isTrashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
  },
];

const sampleScenes: Scene[] = [
  {
    id: 'sc-1',
    projectId: 'proj-1',
    chapterId: 'ch-1',
    title: 'The Pier',
    order: 0,
    contentHtml:
      '<h1>Small Prologue</h1><p>Rain fell across the <strong>old</strong> <em>pier</em>.</p><p style="text-align: center">* * *</p><blockquote>Do not forget to lock the door.</blockquote>',
    contentText: '',
    synopsis: '',
    authorNotes: '',
    status: 'final',
    labelColor: 'indigo',
    povCharacterId: null,
    povName: 'Nadia',
    wordCount: 10,
    charCount: 50,
    isTrashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'sc-2',
    projectId: 'proj-1',
    chapterId: 'ch-2',
    title: 'Skipped Scene',
    order: 0,
    contentHtml: '<p>Chapter two body.</p>',
    contentText: 'Chapter two body.',
    synopsis: '',
    authorNotes: '',
    status: 'idea',
    labelColor: 'none',
    povCharacterId: null,
    povName: '',
    wordCount: 3,
    charCount: 17,
    isTrashed: false,
    trashedAt: null,
    createdAt: 1,
    updatedAt: 1,
  },
];

const baseOptions: CompileOptions = {
  includedChapterIds: ['ch-1'],
  includeTitlePage: true,
  includeChapterTitles: true,
  autoNumberChapters: true,
  sceneBreakSeparator: '* * *',
  pageSize: 'a5',
};

test('parseHtmlToManuscriptBlocks extracts headings, inline formatting, scene breaks, and blockquotes', () => {
  const blocks = parseHtmlToManuscriptBlocks(sampleScenes[0].contentHtml);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  if (blocks[1].type === 'paragraph') {
    assert.equal(blocks[1].runs.some((r) => r.bold && r.text === 'old'), true);
    assert.equal(blocks[1].runs.some((r) => r.italic && r.text === 'pier'), true);
  }
  assert.equal(blocks[2].type, 'sceneBreak');
  assert.equal(blocks[3].type, 'blockquote');
});

test('compileToPlainText and compileToMarkdown honor chapter selection and auto-numbering', () => {
  const txt = compileToPlainText(sampleProject, sampleChapters, sampleScenes, baseOptions);
  assert.ok(txt.includes('DUSK AT THE CRIMSON PIER'));
  assert.ok(txt.includes('By Nadia Vance'));
  assert.ok(txt.includes('Chapter 1: First Encounter'));
  assert.ok(!txt.includes('Chapter two body.'));

  const md = compileToMarkdown(sampleProject, sampleChapters, sampleScenes, baseOptions);
  assert.ok(md.includes('# Dusk at the Crimson Pier'));
  assert.ok(md.includes('## Chapter 1: First Encounter'));
  assert.ok(md.includes('**old** *pier*'));
  assert.ok(!md.includes('Chapter two body.'));
});

test('compileToEpubBlob produces valid EPUB zip structure', async () => {
  const blob = await compileToEpubBlob(sampleProject, sampleChapters, sampleScenes, baseOptions);
  assert.ok(blob.size > 200);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  assert.ok(zip.file('mimetype'));
  assert.ok(zip.file('META-INF/container.xml'));
  assert.ok(zip.file('OEBPS/content.opf'));
  assert.ok(zip.file('OEBPS/chap-1.xhtml'));
  const chapHtml = await zip.file('OEBPS/chap-1.xhtml')!.async('string');
  assert.ok(chapHtml.includes('<strong>old</strong>'));
});

test('compileToDocxBlob and compileToPdfBlob generate non-empty document blobs', async () => {
  const docxBlob = await compileToDocxBlob(sampleProject, sampleChapters, sampleScenes, baseOptions);
  assert.ok(docxBlob.size > 1000);

  const pdfBlob = compileToPdfBlob(sampleProject, sampleChapters, sampleScenes, baseOptions);
  assert.ok(pdfBlob.size > 500);
});
