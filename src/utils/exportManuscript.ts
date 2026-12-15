import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { Chapter, Project, Scene } from '../db/schema';
import { stripHtmlToText } from './textStats';

export type ExportFormat = 'docx' | 'epub' | 'pdf' | 'md' | 'txt';
export type ExportPageSize = 'a4' | 'a5';

export interface CompileOptions {
  includedChapterIds: string[];
  includeTitlePage: boolean;
  includeChapterTitles: boolean;
  autoNumberChapters: boolean;
  sceneBreakSeparator: string;
  pageSize: ExportPageSize;
}

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

export type ManuscriptBlock =
  | { type: 'heading'; level: 1 | 2 | 3; runs: InlineRun[]; align?: 'left' | 'center' | 'right' | 'justify' }
  | { type: 'blockquote'; runs: InlineRun[] }
  | { type: 'sceneBreak' }
  | { type: 'paragraph'; runs: InlineRun[]; align?: 'left' | 'center' | 'right' | 'justify' };

export interface CompiledChapter {
  id: string;
  displayTitle: string;
  scenes: Array<{
    id: string;
    title: string;
    blocks: ManuscriptBlock[];
  }>;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function parseInlineRuns(innerHtml: string): InlineRun[] {
  const normalized = innerHtml.replace(/<br\s*\/?>/gi, '\n');
  const tokens = normalized.split(/(<\/?(?:strong|b|em|i|u|s|strike|del)[^>]*>)/gi);
  const runs: InlineRun[] = [];
  let bold = false;
  let italic = false;
  let underline = false;
  let strike = false;

  for (const token of tokens) {
    if (!token) continue;
    const lower = token.toLowerCase();
    if (lower.startsWith('<strong') || lower.startsWith('<b')) {
      bold = true;
    } else if (lower === '</strong>' || lower === '</b>') {
      bold = false;
    } else if (lower.startsWith('<em') || lower.startsWith('<i')) {
      italic = true;
    } else if (lower === '</em>' || lower === '</i>') {
      italic = false;
    } else if (lower.startsWith('<u')) {
      underline = true;
    } else if (lower === '</u>') {
      underline = false;
    } else if (lower.startsWith('<s') || lower.startsWith('<strike') || lower.startsWith('<del')) {
      strike = true;
    } else if (lower === '</s>' || lower === '</strike>' || lower === '</del>') {
      strike = false;
    } else {
      const cleanText = decodeHtmlEntities(token.replace(/<[^>]+>/g, ''));
      if (cleanText.length > 0) {
        runs.push({ text: cleanText, bold, italic, underline, strike });
      }
    }
  }

  return runs;
}

function extractAlign(attrString: string): 'left' | 'center' | 'right' | 'justify' | undefined {
  const match = attrString.match(/text-align:\s*(left|center|right|justify)/i);
  return match ? (match[1].toLowerCase() as 'left' | 'center' | 'right' | 'justify') : undefined;
}

export function parseHtmlToManuscriptBlocks(html: string): ManuscriptBlock[] {
  const trimmed = (html || '').trim();
  if (!trimmed) return [];

  const blocks: ManuscriptBlock[] = [];
  const blockRegex =
    /<(h1|h2|h3|blockquote|p|hr)([^>]*)>([\s\S]*?)<\/\1>|<hr([^>]*)>/gi;

  let match: RegExpExecArray | null;
  let lastIndex = 0;

  while ((match = blockRegex.exec(trimmed)) !== null) {
    lastIndex = match.index + match[0].length;
    const tag = (match[1] || 'hr').toLowerCase();
    const attrs = match[2] || match[4] || '';
    const inner = match[3] || '';

    if (tag === 'hr') {
      blocks.push({ type: 'sceneBreak' });
      continue;
    }

    const plain = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).trim();
    if (plain === '* * *' || plain === '***' || plain === '~ ~ ~') {
      blocks.push({ type: 'sceneBreak' });
      continue;
    }

    const runs = parseInlineRuns(inner);
    if (runs.length === 0 && !plain) continue;

    const align = extractAlign(attrs);

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      blocks.push({
        type: 'heading',
        level: tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3,
        runs,
        align,
      });
    } else if (tag === 'blockquote') {
      const cleanInner = inner.replace(/<\/?p[^>]*>/gi, ' ').trim();
      const quoteRuns = parseInlineRuns(cleanInner);
      if (quoteRuns.length > 0) {
        blocks.push({ type: 'blockquote', runs: quoteRuns });
      }
    } else {
      blocks.push({ type: 'paragraph', runs, align });
    }
  }

  if (blocks.length === 0 && lastIndex === 0) {
    const fallback = stripHtmlToText(trimmed);
    if (fallback) {
      for (const line of fallback.split('\n')) {
        if (line.trim()) {
          blocks.push({ type: 'paragraph', runs: [{ text: line.trim() }] });
        }
      }
    }
  }

  return blocks;
}

export function buildCompiledChapters(
  chapters: Chapter[],
  scenes: Scene[],
  options: Pick<CompileOptions, 'includedChapterIds' | 'autoNumberChapters'>
): CompiledChapter[] {
  const includedSet = new Set(options.includedChapterIds);
  const activeChapters = chapters
    .filter((c) => !c.isTrashed && includedSet.has(c.id))
    .sort((a, b) => a.order - b.order);

  return activeChapters.map((chapter, idx) => {
    const chScenes = scenes
      .filter((s) => !s.isTrashed && s.chapterId === chapter.id)
      .sort((a, b) => a.order - b.order)
      .map((sc) => ({
        id: sc.id,
        title: sc.title,
        blocks: parseHtmlToManuscriptBlocks(sc.contentHtml),
      }));

    const strippedExisting = chapter.title
      .replace(/^(?:Chapter|Bab)\s+\d+\s*[:.-]?\s*/i, '')
      .trim();
    const displayTitle = options.autoNumberChapters
      ? strippedExisting
        ? `Chapter ${idx + 1}: ${strippedExisting}`
        : `Chapter ${idx + 1}`
      : chapter.title;

    return {
      id: chapter.id,
      displayTitle,
      scenes: chScenes,
    };
  });
}

function runsToPlainText(runs: InlineRun[]): string {
  return runs.map((r) => r.text).join('');
}

function runsToMarkdown(runs: InlineRun[]): string {
  return runs
    .map((r) => {
      let out = r.text;
      if (!out.trim()) return out;
      if (r.bold && r.italic) out = `***${out}***`;
      else if (r.bold) out = `**${out}**`;
      else if (r.italic) out = `*${out}*`;
      if (r.strike) out = `~~${out}~~`;
      return out;
    })
    .join('');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function runsToXhtml(runs: InlineRun[]): string {
  return runs
    .map((r) => {
      let out = escapeXml(r.text).replace(/\n/g, '<br/>');
      if (r.bold) out = `<strong>${out}</strong>`;
      if (r.italic) out = `<em>${out}</em>`;
      if (r.underline) out = `<u>${out}</u>`;
      if (r.strike) out = `<del>${out}</del>`;
      return out;
    })
    .join('');
}

export function compileToPlainText(
  project: Pick<Project, 'title' | 'author' | 'genre' | 'synopsis'>,
  chapters: Chapter[],
  scenes: Scene[],
  options: CompileOptions
): string {
  const compiled = buildCompiledChapters(chapters, scenes, options);
  const lines: string[] = [];

  if (options.includeTitlePage) {
    lines.push(project.title.toUpperCase());
    lines.push(`By ${project.author || 'Author'}`);
    if (project.genre) lines.push(project.genre);
    lines.push('');
    if (project.synopsis) {
      lines.push(project.synopsis);
      lines.push('');
    }
    lines.push('========================================');
    lines.push('');
  }

  compiled.forEach((chapter, cIdx) => {
    if (options.includeChapterTitles) {
      if (cIdx > 0) lines.push('');
      lines.push(chapter.displayTitle);
      lines.push('-'.repeat(Math.min(40, Math.max(8, chapter.displayTitle.length))));
      lines.push('');
    }

    chapter.scenes.forEach((sc, sIdx) => {
      if (sIdx > 0 && options.sceneBreakSeparator) {
        lines.push('');
        lines.push(`        ${options.sceneBreakSeparator}`);
        lines.push('');
      }
      for (const block of sc.blocks) {
        if (block.type === 'sceneBreak') {
          if (options.sceneBreakSeparator) {
            lines.push(`        ${options.sceneBreakSeparator}`);
            lines.push('');
          }
        } else if (block.type === 'blockquote') {
          lines.push(`  "${runsToPlainText(block.runs)}"`);
          lines.push('');
        } else {
          lines.push(runsToPlainText(block.runs));
          lines.push('');
        }
      }
    });
  });

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function compileToMarkdown(
  project: Pick<Project, 'title' | 'author' | 'genre' | 'synopsis'>,
  chapters: Chapter[],
  scenes: Scene[],
  options: CompileOptions
): string {
  const compiled = buildCompiledChapters(chapters, scenes, options);
  const parts: string[] = [];

  if (options.includeTitlePage) {
    parts.push(`# ${project.title}`);
    parts.push(`*By ${project.author || 'Author'}*`);
    if (project.synopsis) {
      parts.push(`> ${project.synopsis}`);
    }
    parts.push('---');
  }

  compiled.forEach((chapter) => {
    if (options.includeChapterTitles) {
      parts.push(`## ${chapter.displayTitle}`);
    }

    chapter.scenes.forEach((sc, sIdx) => {
      if (sIdx > 0 && options.sceneBreakSeparator) {
        parts.push(`<p align="center">${options.sceneBreakSeparator}</p>`);
      }
      for (const block of sc.blocks) {
        if (block.type === 'sceneBreak') {
          if (options.sceneBreakSeparator) {
            parts.push(options.sceneBreakSeparator);
          }
        } else if (block.type === 'heading') {
          const hashes = '#'.repeat(Math.min(6, block.level + 2));
          parts.push(`${hashes} ${runsToMarkdown(block.runs)}`);
        } else if (block.type === 'blockquote') {
          parts.push(`> ${runsToMarkdown(block.runs)}`);
        } else {
          parts.push(runsToMarkdown(block.runs));
        }
      }
    });
  });

  return parts.join('\n\n').trim() + '\n';
}

function mapDocxAlignment(
  align?: 'left' | 'center' | 'right' | 'justify'
): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  if (align === 'left') return AlignmentType.LEFT;
  return undefined;
}

export async function compileToDocxBlob(
  project: Pick<Project, 'title' | 'author' | 'genre' | 'synopsis'>,
  chapters: Chapter[],
  scenes: Scene[],
  options: CompileOptions
): Promise<Blob> {
  const compiled = buildCompiledChapters(chapters, scenes, options);
  const children: Paragraph[] = [];

  if (options.includeTitlePage) {
    children.push(
      new Paragraph({
        text: project.title,
        heading: HeadingLevel.TITLE,
        alignment: AlignmentType.CENTER,
        spacing: { before: 2400, after: 400 },
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 300 },
        children: [
          new TextRun({
            text: `By ${project.author || 'Author'}`,
            italics: true,
            size: 26,
          }),
        ],
      })
    );
    if (project.genre) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
          children: [new TextRun({ text: project.genre, size: 22 })],
        })
      );
    }
    if (project.synopsis) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 300, after: 400 },
          children: [new TextRun({ text: project.synopsis, size: 22 })],
        })
      );
    }
    children.push(new Paragraph({ children: [new PageBreak()] }));
  }

  compiled.forEach((chapter, cIdx) => {
    if (cIdx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    if (options.includeChapterTitles) {
      children.push(
        new Paragraph({
          text: chapter.displayTitle,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 320 },
        })
      );
    }

    chapter.scenes.forEach((sc, sIdx) => {
      if (sIdx > 0 && options.sceneBreakSeparator) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 240 },
            children: [new TextRun({ text: options.sceneBreakSeparator, size: 24 })],
          })
        );
      }

      for (const block of sc.blocks) {
        if (block.type === 'sceneBreak') {
          if (options.sceneBreakSeparator) {
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 240, after: 240 },
                children: [new TextRun({ text: options.sceneBreakSeparator, size: 24 })],
              })
            );
          }
          continue;
        }

        const textRuns = block.runs.map(
          (r) =>
            new TextRun({
              text: r.text,
              bold: r.bold,
              italics: r.italic || block.type === 'blockquote',
              underline: r.underline ? {} : undefined,
              strike: r.strike,
              size: 24,
            })
        );

        if (block.type === 'heading') {
          children.push(
            new Paragraph({
              heading:
                block.level === 1
                  ? HeadingLevel.HEADING_2
                  : HeadingLevel.HEADING_3,
              alignment: mapDocxAlignment(block.align),
              spacing: { before: 260, after: 160 },
              children: textRuns,
            })
          );
        } else if (block.type === 'blockquote') {
          children.push(
            new Paragraph({
              indent: { left: 720, right: 480 },
              spacing: { before: 140, after: 180, line: 340 },
              children: textRuns,
            })
          );
        } else {
          children.push(
            new Paragraph({
              alignment: mapDocxAlignment(block.align),
              spacing: { after: 180, line: 360 },
              children: textRuns,
            })
          );
        }
      }
    });
  });

  const doc = new Document({
    creator: project.author || 'OTG Author App',
    title: project.title,
    description: project.synopsis || undefined,
    sections: [
      {
        properties: {
          page: {
            size:
              options.pageSize === 'a5'
                ? { width: 8391, height: 11906 }
                : { width: 11906, height: 16838 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function compileToEpubBlob(
  project: Pick<Project, 'id' | 'title' | 'author' | 'genre' | 'synopsis'>,
  chapters: Chapter[],
  scenes: Scene[],
  options: CompileOptions
): Promise<Blob> {
  const compiled = buildCompiledChapters(chapters, scenes, options);
  const zip = new JSZip();

  // EPUB 3 requires uncompressed mimetype file first
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  zip.file(
    'OEBPS/styles.css',
    `body { font-family: Georgia, serif; line-height: 1.7; margin: 1.5em; color: #222; }
h1, h2, h3 { font-weight: 600; line-height: 1.3; margin-top: 1.4em; margin-bottom: 0.7em; }
p { margin: 0 0 0.9em 0; text-align: justify; }
p.scene-break { text-align: center; margin: 1.5em 0; letter-spacing: 0.25em; }
blockquote { margin: 1em 1.5em; font-style: italic; color: #444; }
.title-page { text-align: center; margin-top: 25%; }
.author { font-style: italic; margin-top: 1em; color: #555; }`
  );

  const manifestItems: string[] = [
    '<item id="css" href="styles.css" media-type="text/css"/>',
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
  ];
  const spineItems: string[] = [];
  const navLinks: string[] = [];
  const ncxPoints: string[] = [];

  if (options.includeTitlePage) {
    const titleXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en">
<head><title>${escapeXml(project.title)}</title><link rel="stylesheet" type="text/css" href="styles.css"/></head>
<body>
  <div class="title-page">
    <h1>${escapeXml(project.title)}</h1>
    <p class="author">By ${escapeXml(project.author || 'Author')}</p>
    ${project.genre ? `<p>${escapeXml(project.genre)}</p>` : ''}
    ${project.synopsis ? `<blockquote>${escapeXml(project.synopsis)}</blockquote>` : ''}
  </div>
</body>
</html>`;
    zip.file('OEBPS/title.xhtml', titleXhtml);
    manifestItems.push('<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>');
    spineItems.push('<itemref idref="title"/>');
    navLinks.push(`<li><a href="title.xhtml">${escapeXml(project.title)}</a></li>`);
  }

  compiled.forEach((chapter, idx) => {
    const fileId = `chap-${idx + 1}`;
    const href = `${fileId}.xhtml`;
    const bodyParts: string[] = [];

    if (options.includeChapterTitles) {
      bodyParts.push(`<h1>${escapeXml(chapter.displayTitle)}</h1>`);
    }

    chapter.scenes.forEach((sc, sIdx) => {
      if (sIdx > 0 && options.sceneBreakSeparator) {
        bodyParts.push(
          `<p class="scene-break">${escapeXml(options.sceneBreakSeparator)}</p>`
        );
      }

      for (const block of sc.blocks) {
        if (block.type === 'sceneBreak') {
          if (options.sceneBreakSeparator) {
            bodyParts.push(
              `<p class="scene-break">${escapeXml(options.sceneBreakSeparator)}</p>`
            );
          }
        } else if (block.type === 'heading') {
          const tag = `h${Math.min(3, block.level + 1)}`;
          bodyParts.push(`<${tag}>${runsToXhtml(block.runs)}</${tag}>`);
        } else if (block.type === 'blockquote') {
          bodyParts.push(`<blockquote>${runsToXhtml(block.runs)}</blockquote>`);
        } else {
          const styleAttr = block.align ? ` style="text-align: ${block.align}"` : '';
          bodyParts.push(`<p${styleAttr}>${runsToXhtml(block.runs)}</p>`);
        }
      }
    });

    const chapterXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en">
<head><title>${escapeXml(chapter.displayTitle)}</title><link rel="stylesheet" type="text/css" href="styles.css"/></head>
<body>
${bodyParts.join('\n')}
</body>
</html>`;

    zip.file(`OEBPS/${href}`, chapterXhtml);
    manifestItems.push(`<item id="${fileId}" href="${href}" media-type="application/xhtml+xml"/>`);
    spineItems.push(`<itemref idref="${fileId}"/>`);
    navLinks.push(`<li><a href="${href}">${escapeXml(chapter.displayTitle)}</a></li>`);
    ncxPoints.push(
      `<navPoint id="navPoint-${idx + 1}" playOrder="${idx + 1}"><navLabel><text>${escapeXml(
        chapter.displayTitle
      )}</text></navLabel><content src="${href}"/></navPoint>`
    );
  });

  const bookUuid = `urn:uuid:${project.id}`;
  const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en">
<head><title>Table of Contents</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Table of Contents</h1>
    <ol>
      ${navLinks.join('\n      ')}
    </ol>
  </nav>
</body>
</html>`
  );

  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="${escapeXml(bookUuid)}"/></head>
  <docTitle><text>${escapeXml(project.title)}</text></docTitle>
  <navMap>
    ${ncxPoints.join('\n    ')}
  </navMap>
</ncx>`
  );

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">${escapeXml(bookUuid)}</dc:identifier>
    <dc:title>${escapeXml(project.title)}</dc:title>
    <dc:creator>${escapeXml(project.author || 'Author')}</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${modifiedIso}</meta>
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spineItems.join('\n    ')}
  </spine>
</package>`
  );

  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}

export function compileToPdfBlob(
  project: Pick<Project, 'title' | 'author' | 'genre' | 'synopsis'>,
  chapters: Chapter[],
  scenes: Scene[],
  options: CompileOptions
): Blob {
  const compiled = buildCompiledChapters(chapters, scenes, options);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: options.pageSize === 'a5' ? 'a5' : 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = options.pageSize === 'a5' ? 16 : 22;
  const marginTop = 22;
  const marginBottom = 20;
  const maxWidth = pageWidth - marginX * 2;
  let cursorY = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > pageHeight - marginBottom) {
      doc.addPage();
      cursorY = marginTop;
    }
  };

  if (options.includeTitlePage) {
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    const titleLines = doc.splitTextToSize(project.title, maxWidth) as string[];
    cursorY = pageHeight * 0.34;
    doc.text(titleLines, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += titleLines.length * 9 + 6;

    doc.setFont('times', 'italic');
    doc.setFontSize(13);
    doc.text(`By ${project.author || 'Author'}`, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 8;

    if (project.genre) {
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.text(project.genre, pageWidth / 2, cursorY, { align: 'center' });
    }

    doc.addPage();
    cursorY = marginTop;
  }

  compiled.forEach((chapter, cIdx) => {
    if (cIdx > 0) {
      doc.addPage();
      cursorY = marginTop;
    }

    if (options.includeChapterTitles) {
      doc.setFont('times', 'bold');
      doc.setFontSize(16);
      const chLines = doc.splitTextToSize(chapter.displayTitle, maxWidth) as string[];
      ensureSpace(chLines.length * 7 + 8);
      doc.text(chLines, marginX, cursorY);
      cursorY += chLines.length * 7 + 6;
    }

    chapter.scenes.forEach((sc, sIdx) => {
      if (sIdx > 0 && options.sceneBreakSeparator) {
        ensureSpace(12);
        doc.setFont('times', 'normal');
        doc.setFontSize(11);
        doc.text(options.sceneBreakSeparator, pageWidth / 2, cursorY + 2, { align: 'center' });
        cursorY += 10;
      }

      for (const block of sc.blocks) {
        if (block.type === 'sceneBreak') {
          if (options.sceneBreakSeparator) {
            ensureSpace(12);
            doc.setFont('times', 'normal');
            doc.setFontSize(11);
            doc.text(options.sceneBreakSeparator, pageWidth / 2, cursorY + 2, { align: 'center' });
            cursorY += 10;
          }
          continue;
        }

        const text = runsToPlainText(block.runs).trim();
        if (!text) continue;

        if (block.type === 'heading') {
          doc.setFont('times', 'bold');
          doc.setFontSize(block.level === 1 ? 14 : 12.5);
          const lines = doc.splitTextToSize(text, maxWidth) as string[];
          ensureSpace(lines.length * 6 + 6);
          doc.text(lines, marginX, cursorY);
          cursorY += lines.length * 6 + 4;
        } else if (block.type === 'blockquote') {
          doc.setFont('times', 'italic');
          doc.setFontSize(11);
          const lines = doc.splitTextToSize(text, maxWidth - 10) as string[];
          ensureSpace(lines.length * 5.2 + 5);
          doc.text(lines, marginX + 6, cursorY);
          cursorY += lines.length * 5.2 + 4;
        } else {
          doc.setFont('times', 'normal');
          doc.setFontSize(11.5);
          const lines = doc.splitTextToSize(text, maxWidth) as string[];
          for (const line of lines) {
            ensureSpace(6);
            doc.text(line, marginX, cursorY);
            cursorY += 5.4;
          }
          cursorY += 3;
        }
      }
    });
  });

  // Add page numbers on content pages
  const totalPages = doc.getNumberOfPages();
  const startPage = options.includeTitlePage ? 2 : 1;
  for (let p = startPage; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    const label = String(options.includeTitlePage ? p - 1 : p);
    doc.text(label, pageWidth / 2, pageHeight - 10, { align: 'center' });
  }

  return doc.output('blob');
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9\-_]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'otg-author-manuscript'
  );
}
