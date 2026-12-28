import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bookmarkNeedsOrganization,
  buildOrganizationProposal,
  heuristicOrganize,
  sanitizeOrganizationSuggestion,
  uniqueTags,
} from '../src/server/organize.ts';
import type { Bookmark, FolderNode } from '../src/types/bookmark.ts';

const folders: FolderNode[] = [
  {
    id: 'fld-tech',
    name: 'Technology',
    parentId: null,
    category: 'Technology',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'fld-sec',
    name: 'Cybersecurity',
    parentId: 'fld-tech',
    category: 'Technology',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'fld-design',
    name: 'Design Systems',
    parentId: null,
    category: 'Design',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

function sampleBookmark(overrides: Partial<Bookmark> = {}): Bookmark {
  return {
    id: 'bm-1',
    title: 'OWASP Top Ten',
    url: 'https://owasp.org/www-project-top-ten/',
    normalizedUrl: 'https://owasp.org/www-project-top-ten',
    favicon: '',
    description: 'Web application security risks.',
    aiSummary: '',
    category: 'Uncategorized',
    subcategory: '',
    folderId: null,
    tags: [],
    isFavorite: false,
    status: 'unchecked',
    httpStatus: null,
    redirectUrl: null,
    lastCheckedAt: null,
    notes: '',
    visitCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('bookmark organization helpers', () => {
  it('normalizes and deduplicates tags', () => {
    assert.deepEqual(uniqueTags([' AI ', 'ai', 'Web Tools', '']), ['ai', 'web-tools']);
  });

  it('classifies a security site and reuses an existing folder', () => {
    const suggestion = heuristicOrganize({
      url: 'https://owasp.org/www-project-top-ten/',
      title: 'OWASP Top Ten',
      description: 'Standard awareness document for web application security.',
      folders,
      existingCategories: ['Technology', 'Design'],
    });

    assert.equal(suggestion.category, 'Technology');
    assert.equal(suggestion.subcategory, 'Cybersecurity');
    assert.equal(suggestion.suggestedFolderId, 'fld-sec');
    assert.equal(suggestion.source, 'fallback');
    assert.ok(suggestion.tags.includes('security'));
    assert.equal(suggestion.tags.includes('owasp'), false);
    assert.ok(suggestion.aiSummary.length > 0);
  });

  it('prefers developer tools for GitHub over generic AI marketing copy', () => {
    const suggestion = heuristicOrganize({
      url: 'https://github.com/',
      title: 'GitHub',
      description:
        'Join the world\'s most widely adopted, AI-powered developer platform with agents and automation.',
      folders: [
        ...folders,
        {
          id: 'fld-ai',
          name: 'Artificial Intelligence',
          parentId: null,
          category: 'Artificial Intelligence',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      existingCategories: ['Technology', 'Artificial Intelligence'],
    });

    assert.equal(suggestion.category, 'Technology');
    assert.equal(suggestion.subcategory, 'Developer Tools');
  });

  it('does not treat every https URL as a networking bookmark', () => {
    const suggestion = heuristicOrganize({
      url: 'https://example.com/hardware-notes',
      title: 'Sample hardware notes',
      description: 'Synthetic notes about CPUs and GPUs.',
      folders,
      existingCategories: ['Technology'],
    });

    assert.equal(suggestion.category, 'Technology');
    assert.equal(suggestion.subcategory, 'Hardware');
    assert.equal(suggestion.suggestedFolderId, null);
    assert.equal(suggestion.suggestedNewFolderName, 'Hardware');
  });

  it('classifies an accessibility page toward design', () => {
    const suggestion = heuristicOrganize({
      url: 'https://www.w3.org/WAI/standards-guidelines/wcag/',
      title: 'WCAG Overview',
      description: 'Accessibility standards for contrast and keyboard navigation.',
      folders,
      existingCategories: ['Design'],
    });

    assert.equal(suggestion.category, 'Design');
    assert.equal(suggestion.subcategory, 'Accessibility');
    assert.equal(suggestion.suggestedFolderId, null);
    assert.equal(suggestion.suggestedNewFolderName, 'Accessibility');
    assert.equal(suggestion.source, 'fallback');
  });

  it('sanitizes AI output against the current library', () => {
    const suggestion = sanitizeOrganizationSuggestion(
      {
        category: 'technology',
        subcategory: 'Cybersecurity',
        tags: ['Security', 'OWASP', 'security'],
        aiSummary: 'A security reference.',
        suggestedFolderId: 'missing-folder',
        suggestedNewFolderName: 'Cybersecurity',
      },
      {
        url: 'https://owasp.org/',
        title: 'OWASP',
        description: 'Security',
        folders,
        existingCategories: ['Technology'],
        source: 'ai',
      }
    );

    assert.equal(suggestion.category, 'Technology');
    assert.equal(suggestion.suggestedFolderId, 'fld-sec');
    assert.equal(suggestion.suggestedNewFolderName, null);
    assert.deepEqual(suggestion.tags, ['security', 'owasp']);
    assert.equal(suggestion.source, 'ai');
  });

  it('flags bookmarks that still need organization', () => {
    assert.equal(bookmarkNeedsOrganization(sampleBookmark()), true);
    assert.equal(
      bookmarkNeedsOrganization(
        sampleBookmark({
          category: 'Technology',
          folderId: 'fld-sec',
          tags: ['security'],
          aiSummary: 'A saved security reference.',
        })
      ),
      false
    );
  });

  it('builds a reviewable proposal instead of applying changes', () => {
    const bookmark = sampleBookmark();
    const suggestion = heuristicOrganize({
      url: bookmark.url,
      title: bookmark.title,
      description: bookmark.description,
      folders,
      existingCategories: ['Technology'],
    });
    const proposal = buildOrganizationProposal({ bookmark, suggestion, folders });

    assert.ok(proposal);
    assert.equal(proposal?.bookmarkId, bookmark.id);
    assert.equal(proposal?.status, 'pending');
    assert.match(proposal?.reason || '', /Review before applying/);
  });
});
