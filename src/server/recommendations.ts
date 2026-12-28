import type { Bookmark, FolderNode } from '../types/bookmark.js';
import { findNestedSubcategoryFolder, findCategoryRootFolder } from './folders.js';
import { heuristicOrganize } from './organize.js';

export interface GeneratedRecommendation {
  type: 'move_folder' | 'new_folder' | 'recategorize';
  title: string;
  reason: string;
  bookmarkIds: string[];
  targetFolderId: string | null;
  suggestedFolderName: string;
  suggestedCategory: string;
  suggestedSubcategory: string;
}

export function generateLocalFolderRecommendations(
  bookmarks: Bookmark[],
  folders: FolderNode[]
): GeneratedRecommendation[] {
  const existingCategories = Array.from(
    new Set(bookmarks.map((bookmark) => bookmark.category).filter(Boolean))
  );
  const groups = new Map<
    string,
    {
      category: string;
      subcategory: string;
      bookmarkIds: string[];
    }
  >();

  for (const bookmark of bookmarks) {
    const needsHelp =
      !bookmark.folderId ||
      !bookmark.category ||
      bookmark.category === 'Uncategorized' ||
      !bookmark.subcategory;
    if (!needsHelp) continue;

    const suggestion = heuristicOrganize({
      url: bookmark.url,
      title: bookmark.title,
      description: bookmark.description || bookmark.aiSummary,
      textSnippet: bookmark.aiSummary,
      folders,
      existingCategories,
    });
    if (!suggestion.category || suggestion.category === 'Uncategorized') continue;

    const key = `${suggestion.category}::${suggestion.subcategory || suggestion.category}`;
    const group = groups.get(key) || {
      category: suggestion.category,
      subcategory: suggestion.subcategory,
      bookmarkIds: [],
    };
    group.bookmarkIds.push(bookmark.id);
    groups.set(key, group);
  }

  return Array.from(groups.values())
    .map((group) => {
      const nested = group.subcategory
        ? findNestedSubcategoryFolder(folders, group.category, group.subcategory)
        : null;
      const categoryRoot = findCategoryRootFolder(folders, group.category);
      const target = nested || categoryRoot;
      const folderName = group.subcategory || group.category;
      return {
        type: (target ? 'move_folder' : 'new_folder') as 'move_folder' | 'new_folder',
        title: target
          ? `File related bookmarks in ${folderName}`
          : `Create ${group.category} / ${folderName}`,
        reason: `These saved websites look related to ${group.category}${
          group.subcategory ? ` / ${group.subcategory}` : ''
        }. Review the group before moving anything.`,
        bookmarkIds: group.bookmarkIds,
        targetFolderId: target?.id ?? null,
        suggestedFolderName: folderName,
        suggestedCategory: group.category,
        suggestedSubcategory: group.subcategory,
      };
    })
    .filter((item) => item.bookmarkIds.length > 0)
    .slice(0, 4);
}
