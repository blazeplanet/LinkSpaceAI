import crypto from 'node:crypto';
import type { FolderNode } from '../types/bookmark.js';

const MAX_FOLDERS = 200;

function normalizeLabel(value: string): string {
  return value.trim().toLowerCase();
}

function findChildFolder(
  folders: FolderNode[],
  parentId: string | null,
  name: string
): FolderNode | undefined {
  const needle = normalizeLabel(name);
  if (!needle) return undefined;
  return folders.find(
    (folder) => folder.parentId === parentId && normalizeLabel(folder.name) === needle
  );
}

function createFolder(
  folders: FolderNode[],
  input: { name: string; parentId: string | null; category: string | null }
): FolderNode | null {
  if (folders.length >= MAX_FOLDERS) return null;
  const folder: FolderNode = {
    id: `fld-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    parentId: input.parentId,
    category: input.category,
    createdAt: new Date().toISOString(),
  };
  folders.push(folder);
  return folder;
}

export function findCategoryRootFolder(
  folders: FolderNode[],
  category: string
): FolderNode | null {
  const needle = normalizeLabel(category);
  if (!needle) return null;

  return (
    findChildFolder(folders, null, category) ||
    folders.find(
      (folder) =>
        folder.parentId === null && normalizeLabel(folder.category || '') === needle
    ) ||
    null
  );
}

export function findNestedSubcategoryFolder(
  folders: FolderNode[],
  category: string,
  subcategory: string
): FolderNode | null {
  const subNeedle = normalizeLabel(subcategory);
  if (!subNeedle) return null;

  const categoryRoot = findCategoryRootFolder(folders, category);
  if (categoryRoot) {
    const nested = findChildFolder(folders, categoryRoot.id, subcategory);
    if (nested) return nested;
  }

  return (
    folders.find(
      (folder) =>
        normalizeLabel(folder.name) === subNeedle &&
        (!category || normalizeLabel(folder.category || '') === normalizeLabel(category))
    ) || null
  );
}

export function ensureNestedCategoryFolders(
  folders: FolderNode[],
  category: string,
  subcategory: string,
  customFolderName?: string | null
): { folderId: string | null; created: FolderNode[] } {
  const created: FolderNode[] = [];
  const cleanCategory = category.trim();
  const cleanSubcategory = subcategory.trim();
  const cleanCustom = (customFolderName || '').trim();
  const uncategorized =
    !cleanCategory || normalizeLabel(cleanCategory) === 'uncategorized';

  if (uncategorized) {
    if (!cleanCustom) return { folderId: null, created };
    const existing =
      findChildFolder(folders, null, cleanCustom) ||
      folders.find((folder) => normalizeLabel(folder.name) === normalizeLabel(cleanCustom));
    if (existing) return { folderId: existing.id, created };
    const folder = createFolder(folders, {
      name: cleanCustom,
      parentId: null,
      category: cleanCategory || null,
    });
    if (folder) created.push(folder);
    return { folderId: folder?.id ?? null, created };
  }

  let categoryRoot = findCategoryRootFolder(folders, cleanCategory);
  if (!categoryRoot) {
    categoryRoot = createFolder(folders, {
      name: cleanCategory,
      parentId: null,
      category: cleanCategory,
    });
    if (categoryRoot) created.push(categoryRoot);
  }
  if (!categoryRoot) return { folderId: null, created };

  const leafName = cleanCustom || cleanSubcategory;
  if (!leafName || normalizeLabel(leafName) === normalizeLabel(cleanCategory)) {
    return { folderId: categoryRoot.id, created };
  }

  const existingLeaf =
    findChildFolder(folders, categoryRoot.id, leafName) ||
    findNestedSubcategoryFolder(folders, cleanCategory, leafName);
  if (existingLeaf) return { folderId: existingLeaf.id, created };

  const nested = createFolder(folders, {
    name: leafName,
    parentId: categoryRoot.id,
    category: cleanCategory,
  });
  if (nested) created.push(nested);
  return { folderId: nested?.id ?? categoryRoot.id, created };
}
