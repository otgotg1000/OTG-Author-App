export interface TextMatchSnippet {
  index: number;
  snippet: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findMatchesInText(
  text: string,
  query: string,
  matchCase = false
): TextMatchSnippet[] {
  if (!query) return [];
  const flags = matchCase ? 'g' : 'gi';
  const regex = new RegExp(escapeRegExp(query), flags);
  const results: TextMatchSnippet[] = [];

  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const start = Math.max(0, match.index - 24);
    const end = Math.min(text.length, match.index + match[0].length + 24);
    const prefix = start > 0 ? '...' : '';
    const suffix = end < text.length ? '...' : '';
    results.push({
      index: match.index,
      snippet: `${prefix}${text.slice(start, end)}${suffix}`,
    });
    if (match[0].length === 0) {
      regex.lastIndex += 1;
    }
  }
  return results;
}

/**
 * Replaces occurrences of `query` with `replacement` strictly inside HTML text segments,
 * never modifying HTML tag names or attributes.
 */
export function replaceInHtmlPreservingTags(
  html: string,
  query: string,
  replacement: string,
  options: { matchCase?: boolean; replaceAll?: boolean } = {}
): { html: string; count: number } {
  if (!query || !html) {
    return { html, count: 0 };
  }

  const { matchCase = false, replaceAll = true } = options;
  const escapedQuery = escapeRegExp(query);
  const parts = html.split(/(<[^>]+>)/g);
  let totalCount = 0;

  const updatedParts = parts.map((segment) => {
    if (!segment || (segment.startsWith('<') && segment.endsWith('>'))) {
      return segment;
    }
    if (!replaceAll && totalCount >= 1) {
      return segment;
    }

    const regex = new RegExp(escapedQuery, matchCase ? 'g' : 'gi');
    if (replaceAll) {
      let localMatches = 0;
      const next = segment.replace(regex, () => {
        localMatches += 1;
        return replacement;
      });
      totalCount += localMatches;
      return next;
    }

    const singleRegex = new RegExp(escapedQuery, matchCase ? '' : 'i');
    if (singleRegex.test(segment)) {
      totalCount += 1;
      return segment.replace(singleRegex, () => replacement);
    }
    return segment;
  });

  return {
    html: updatedParts.join(''),
    count: totalCount,
  };
}
