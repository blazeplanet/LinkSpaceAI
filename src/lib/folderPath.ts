import type { FolderNode } from '../types/bookmark';

export function folderPathLabel(
  folders: FolderNode[],
  folderId: string | null | undefined
): string {
  if (!folderId) return 'No folder';

  const names: string[] = [];
  const seen = new Set<string>();
  let cursor: string | null = folderId;

  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const folder = folders.find((item) => item.id === cursor);
    if (!folder) break;
    names.unshift(folder.name);
    cursor = folder.parentId;
  }

  return names.join(' / ') || 'Unknown folder';
}

export function nestedFolderOptionLabel(folders: FolderNode[], folder: FolderNode): string {
  return folderPathLabel(folders, folder.id);
}
