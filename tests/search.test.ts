import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applySearchFilters,
  cosineSimilarity,
  localSemanticSearch,
  parseSearchQuery,
} from '../src/server/search.ts';
import type { Bookmark } from '../src/types/bookmark.ts';

function sampleBookmark(overrides: Partial<Bookmark> = {}): Bookmark {
  return {
    id: 'bm-1',
    title: 'OWASP Top Ten',
    url: 'https://owasp.org/www-project-top-ten/',
    normalizedUrl: 'https://owasp.org/www-project-top-ten',
    favicon: '',
    description: 'Standard awareness document for web application security.',
    aiSummary: 'A guide to the most critical web application security risks.',
    category: 'Technology',
    subcategory: 'Cybersecurity',
    folderId: 'fld-sec',
    tags: ['security', 'owasp'],
    isFavorite: true,
    status: 'ok',
    httpStatus: 200,
    redirectUrl: null,
    lastCheckedAt: null,
    notes: '',
    visitCount: 0,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('local semantic search', () => {
  it('finds a security bookmark from a natural-language query', () => {
    const result = localSemanticSearch('Find websites about learning cybersecurity', [
      sampleBookmark(),
      sampleBookmark({
        id: 'bm-2',
        title: 'Tailwind CSS Documentation',
        url: 'https://tailwindcss.com/docs',
        category: 'Design',
        subcategory: 'Design Systems',
        tags: ['css'],
        description: 'Utility-first CSS framework.',
        aiSummary: 'Official Tailwind CSS guide.',
        isFavorite: false,
      }),
    ]);

    assert.equal(result.source, 'local');
    assert.equal(result.bookmarkIds[0], 'bm-1');
    assert.equal(result.bookmarkIds.includes('bm-2'), false);

    const loose = localSemanticSearch('Find websites about learning cybersecurity', [
      sampleBookmark(),
      sampleBookmark({
        id: 'bm-arxiv',
        title: 'arXiv Artificial Intelligence Papers',
        url: 'https://arxiv.org/list/cs.AI/recent',
        category: 'Artificial Intelligence',
        subcategory: 'AI Research',
        tags: ['research', 'ml'],
        description: 'Daily preprints in artificial intelligence.',
        aiSummary: 'Open-access archive of recent machine learning preprints.',
        isFavorite: false,
      }),
    ]);
    assert.equal(loose.bookmarkIds.includes('bm-arxiv'), false);
    assert.match(result.explanation, /local meaning-based search/i);
  });

  it('understands last-month and favorites filters in the query', () => {
    const now = Date.parse('2026-12-28T00:00:00.000Z');
    const parsed = parseSearchQuery('Find favorite business resources I saved last month', now);
    assert.equal(parsed.favoritesOnly, true);
    assert.ok(parsed.sinceMs);
    assert.equal(parsed.dateLabel, 'saved in the last month');

    const recentFavorite = sampleBookmark({
      id: 'bm-biz',
      title: 'Stripe Atlas Startup Guides',
      category: 'Business',
      subcategory: 'Entrepreneurship',
      tags: ['startup'],
      description: 'SaaS pricing guides.',
      aiSummary: 'Business playbooks.',
      isFavorite: true,
      createdAt: '2026-12-10T00:00:00.000Z',
    });
    const oldFavorite = sampleBookmark({
      ...recentFavorite,
      id: 'bm-old',
      createdAt: '2026-10-01T00:00:00.000Z',
    });

    const result = localSemanticSearch(
      'Find favorite business resources I saved last month',
      [recentFavorite, oldFavorite, sampleBookmark({ isFavorite: false })],
      now
    );
    assert.deepEqual(result.bookmarkIds, ['bm-biz']);
  });

  it('keeps embedding matches inside the same date and favorite filters', () => {
    const now = Date.parse('2026-12-28T00:00:00.000Z');
    const kept = applySearchFilters(
      ['bm-1', 'bm-2'],
      [
        sampleBookmark({ id: 'bm-1', isFavorite: true, createdAt: '2026-12-20T00:00:00.000Z' }),
        sampleBookmark({ id: 'bm-2', isFavorite: false, createdAt: '2026-12-20T00:00:00.000Z' }),
      ],
      'favorite security sites saved last month',
      now
    );
    assert.deepEqual(kept, ['bm-1']);
  });

  it('scores identical embedding vectors as a perfect match', () => {
    assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  });
});
