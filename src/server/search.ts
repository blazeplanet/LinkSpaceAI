import type { Bookmark } from '../types/bookmark.js';

export interface SemanticSearchResult {
  bookmarkIds: string[];
  explanation: string;
  source: 'embeddings' | 'ai' | 'local';
  warning: string | null;
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'about',
  'all',
  'any',
  'are',
  'bookmark',
  'bookmarks',
  'find',
  'for',
  'from',
  'i',
  'in',
  'last',
  'me',
  'my',
  'of',
  'on',
  'or',
  'please',
  'related',
  'resource',
  'resources',
  'saved',
  'show',
  'site',
  'sites',
  'the',
  'this',
  'to',
  'tool',
  'tools',
  'website',
  'websites',
  'with',
]);

const GENERIC_QUERY_WORDS = new Set([
  'learn',
  'learning',
  'guide',
  'guides',
  'docs',
  'documentation',
  'tutorial',
  'tutorials',
  'course',
  'courses',
  'computer',
]);

const SYNONYMS: Record<string, string[]> = {
  cybersecurity: ['security', 'cyber', 'infosec', 'owasp', 'vulnerability', 'privacy'],
  security: ['cybersecurity', 'cyber', 'owasp', 'privacy'],
  ai: ['artificial', 'intelligence', 'llm', 'machine', 'learning', 'gemini', 'openai'],
  'artificial-intelligence': ['ai', 'llm', 'gemini'],
  video: ['generation', 'runway', 'sora'],
  crypto: ['cryptocurrency', 'bitcoin', 'finance'],
  cryptocurrency: ['crypto', 'bitcoin', 'finance'],
};

export interface ParsedSearchQuery {
  raw: string;
  tokens: string[];
  expandedTokens: string[];
  favoritesOnly: boolean;
  brokenOnly: boolean;
  sinceMs: number | null;
  dateLabel: string | null;
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]+/g, ' ')
    .split(/[\s/_-]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function expandTokens(tokens: string[]): string[] {
  const expanded = new Set(tokens);
  for (const token of tokens) {
    for (const synonym of SYNONYMS[token] || []) {
      expanded.add(synonym);
    }
  }
  return Array.from(expanded);
}

export function parseSearchQuery(query: string, now = Date.now()): ParsedSearchQuery {
  const raw = query.trim();
  const lower = raw.toLowerCase();
  let sinceMs: number | null = null;
  let dateLabel: string | null = null;

  if (/\blast month\b/.test(lower)) {
    sinceMs = now - 30 * 86400_000;
    dateLabel = 'saved in the last month';
  } else if (/\b(this|last) week\b/.test(lower) || /\brecent(ly)?\b/.test(lower)) {
    sinceMs = now - 7 * 86400_000;
    dateLabel = 'saved recently';
  } else if (/\btoday\b/.test(lower)) {
    sinceMs = now - 86400_000;
    dateLabel = 'saved today';
  }

  const tokens = tokenize(raw.replace(/\b(last month|this week|last week|recently|recent|today)\b/g, ' '));
  return {
    raw,
    tokens,
    expandedTokens: expandTokens(tokens),
    favoritesOnly: /\bfavorites?\b/.test(lower),
    brokenOnly: /\b(broken|unreachable|dead)\b/.test(lower),
    sinceMs,
    dateLabel,
  };
}

function bookmarkHaystack(bookmark: Bookmark): string {
  return [
    bookmark.title,
    bookmark.url,
    bookmark.description,
    bookmark.aiSummary,
    bookmark.category,
    bookmark.subcategory,
    bookmark.notes,
    bookmark.tags.join(' '),
  ]
    .join(' ')
    .toLowerCase();
}

function fieldScore(haystack: string, token: string, weight: number): number {
  if (!token) return 0;
  if (haystack.includes(token)) return weight;
  return 0;
}

export function scoreBookmark(bookmark: Bookmark, parsed: ParsedSearchQuery): number {
  if (parsed.favoritesOnly && !bookmark.isFavorite) return 0;
  if (parsed.brokenOnly && bookmark.status !== 'error' && bookmark.status !== 'unreachable') {
    return 0;
  }
  if (parsed.sinceMs && new Date(bookmark.createdAt).getTime() < parsed.sinceMs) {
    return 0;
  }

  const title = bookmark.title.toLowerCase();
  const category = `${bookmark.category} ${bookmark.subcategory}`.toLowerCase();
  const tags = bookmark.tags.join(' ').toLowerCase();
  const summary = `${bookmark.aiSummary} ${bookmark.description} ${bookmark.notes}`.toLowerCase();
  const url = bookmark.url.toLowerCase();
  const haystack = bookmarkHaystack(bookmark);

  let score = 0;
  let matchedOriginalToken = false;
  let matchedDistinctiveToken = false;
  const distinctiveTokens = parsed.tokens.filter((token) => !GENERIC_QUERY_WORDS.has(token));
  const distinctiveExpanded = expandTokens(distinctiveTokens);
  const phrase = parsed.tokens.join(' ');
  if (phrase && title.includes(phrase)) score += 12;
  if (phrase && haystack.includes(phrase)) score += 6;

  for (const token of parsed.tokens) {
    const tokenScore =
      fieldScore(title, token, 7) +
      fieldScore(category, token, 5) +
      fieldScore(tags, token, 5) +
      fieldScore(summary, token, 3) +
      fieldScore(url, token, 2);
    if (tokenScore > 0) {
      matchedOriginalToken = true;
      if (!GENERIC_QUERY_WORDS.has(token)) matchedDistinctiveToken = true;
    }
    score += tokenScore;
  }

  for (const token of parsed.expandedTokens) {
    if (parsed.tokens.includes(token)) continue;
    const synonymScore =
      fieldScore(title, token, 3) +
      fieldScore(category, token, 3) +
      fieldScore(tags, token, 2) +
      fieldScore(summary, token, 1);
    if (synonymScore > 0) {
      matchedOriginalToken = true;
      if (distinctiveExpanded.includes(token)) matchedDistinctiveToken = true;
    }
    score += synonymScore;
  }

  if (!matchedOriginalToken && parsed.tokens.length > 0) {
    return 0;
  }
  if (distinctiveTokens.length > 0 && !matchedDistinctiveToken) {
    return 0;
  }

  if (parsed.tokens.length === 0 && (parsed.favoritesOnly || parsed.brokenOnly || parsed.sinceMs)) {
    return 1;
  }

  return score;
}

export function localSemanticSearch(
  query: string,
  bookmarks: Bookmark[],
  now = Date.now()
): SemanticSearchResult {
  const parsed = parseSearchQuery(query, now);
  const ranked = bookmarks
    .map((bookmark) => ({ id: bookmark.id, score: scoreBookmark(bookmark, parsed) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const filters = [
    parsed.dateLabel,
    parsed.favoritesOnly ? 'favorites only' : null,
    parsed.brokenOnly ? 'broken links only' : null,
  ].filter(Boolean);

  const explanationParts = [
    ranked.length > 0
      ? `Found ${ranked.length} bookmark${ranked.length === 1 ? '' : 's'} using local meaning-based search across titles, categories, tags, and summaries.`
      : 'No local matches were found for that search.',
  ];
  if (filters.length > 0) {
    explanationParts.push(`Applied filters: ${filters.join(', ')}.`);
  }

  return {
    bookmarkIds: ranked.map((item) => item.id),
    explanation: explanationParts.join(' '),
    source: 'local',
    warning: null,
  };
}

export function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length === 0 || right.length === 0 || left.length !== right.length) return 0;
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let i = 0; i < left.length; i += 1) {
    dot += left[i] * right[i];
    leftNorm += left[i] * left[i];
    rightNorm += right[i] * right[i];
  }
  if (leftNorm === 0 || rightNorm === 0) return 0;
  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

export function bookmarkEmbeddingText(bookmark: Bookmark): string {
  return [
    bookmark.title,
    bookmark.url,
    bookmark.category,
    bookmark.subcategory,
    bookmark.tags.join(', '),
    bookmark.aiSummary || bookmark.description,
    bookmark.notes,
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);
}

export function applySearchFilters(
  bookmarkIds: string[],
  bookmarks: Bookmark[],
  query: string,
  now = Date.now()
): string[] {
  const parsed = parseSearchQuery(query, now);
  const byId = new Map(bookmarks.map((bookmark) => [bookmark.id, bookmark]));
  return bookmarkIds.filter((id) => {
    const bookmark = byId.get(id);
    if (!bookmark) return false;
    if (parsed.favoritesOnly && !bookmark.isFavorite) return false;
    if (parsed.brokenOnly && bookmark.status !== 'error' && bookmark.status !== 'unreachable') {
      return false;
    }
    if (parsed.sinceMs && new Date(bookmark.createdAt).getTime() < parsed.sinceMs) {
      return false;
    }
    return true;
  });
}
