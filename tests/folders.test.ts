import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { folderPathLabel } from '../src/lib/folderPath.ts';
import {
  ensureNestedCategoryFolders,
  findNestedSubcategoryFolder,
} from '../src/server/folders.ts';
import { generateLocalFolderRecommendations } from '../src/server/recommendations.ts';
import { matchExistingFolder } from '../src/server/organize.ts';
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
];

describe('nested category folders', () => {
  it('reuses an existing subcategory folder under its category', () => {
    const match = matchExistingFolder(folders, 'Technology', 'Cybersecurity');
    assert.equal(match?.id, 'fld-sec');
    assert.equal(findNestedSubcategoryFolder(folders, 'Technology', 'Cybersecurity')?.id, 'fld-sec');
    assert.equal(folderPathLabel(folders, 'fld-sec'), 'Technology / Cybersecurity');
  });

  it('creates a category root and nested subcategory when they are missing', () => {
    const libraryFolders = [...folders];
    const result = ensureNestedCategoryFolders(
      libraryFolders,
      'Artificial Intelligence',
      'AI Video Generation'
    );

    assert.ok(result.folderId);
    assert.equal(result.created.length, 2);
    const nested = libraryFolders.find((folder) => folder.id === result.folderId);
    const parent = libraryFolders.find((folder) => folder.id === nested?.parentId);
    assert.equal(nested?.name, 'AI Video Generation');
    assert.equal(parent?.name, 'Artificial Intelligence');
    assert.equal(parent?.parentId, null);
    assert.equal(folderPathLabel(libraryFolders, result.folderId), 'Artificial Intelligence / AI Video Generation');
  });

  it('does not create a second copy of an existing nested folder', () => {
    const libraryFolders = [...folders];
    const first = ensureNestedCategoryFolders(libraryFolders, 'Technology', 'Cybersecurity');
    const second = ensureNestedCategoryFolders(libraryFolders, 'Technology', 'Cybersecurity');
    assert.equal(first.folderId, 'fld-sec');
    assert.equal(second.folderId, 'fld-sec');
    assert.equal(libraryFolders.length, 2);
  });
});

describe('local folder recommendations', () => {
  it('groups unfiled security bookmarks without applying the move', () => {
    const bookmark: Bookmark = {
      id: 'bm-unfiled',
      title: 'OWASP Cheat Sheets',
      url: 'https://owasp.org/www-project-cheat-sheets/',
      normalizedUrl: 'https://owasp.org/www-project-cheat-sheets',
      favicon: '',
      description: 'Application security guidance.',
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
    };

    const recommendations = generateLocalFolderRecommendations([bookmark], folders);
    assert.equal(recommendations.length, 1);
    assert.deepEqual(recommendations[0].bookmarkIds, ['bm-unfiled']);
    assert.equal(recommendations[0].suggestedCategory, 'Technology');
    assert.equal(recommendations[0].suggestedSubcategory, 'Cybersecurity');
    assert.equal(recommendations[0].targetFolderId, 'fld-sec');
    assert.equal(bookmark.folderId, null);
  });
});
