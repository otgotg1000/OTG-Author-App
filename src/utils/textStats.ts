export interface TextMetrics {
  wordCount: number;
  charCount: number;
  charCountNoSpaces: number;
  readingMinutes: number;
}

/**
 * Strips HTML tags into normalized plain text while preserving block boundaries.
 */
export function stripHtmlToText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Counts words in plain text, ignoring standalone scene-break ornaments like "* * *".
 */
export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  const tokens = cleaned
    .split(/\s+/)
    .filter((token) => /[a-zA-Z0-9\u00C0-\u024F]/.test(token));
  return tokens.length;
}

export function estimateReadingMinutes(wordCount: number, wordsPerMinute = 200): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.ceil(wordCount / wordsPerMinute));
}

export function computeTextMetrics(text: string): TextMetrics {
  const normalized = text.trim();
  const wordCount = countWords(normalized);
  const charCount = normalized.length;
  const charCountNoSpaces = normalized.replace(/\s+/g, '').length;
  const readingMinutes = estimateReadingMinutes(wordCount);
  return {
    wordCount,
    charCount,
    charCountNoSpaces,
    readingMinutes,
  };
}
