import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Folder, FolderPlus, Pencil, Trash2 } from 'lucide-react';
import type { Bookmark, FolderNode } from '../types/bookmark';

interface FolderTreeProps {
  folders: FolderNode[];
  bookmarks: Bookmark[];
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string) => void;
  onCreateFolder: (name: string, parentId: string | null) => Promise<void>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onDeleteFolder: (id: string, name: string) => Promise<void>;
  onDropBookmarkToFolder: (bookmarkId: string, folderId: string) => Promise<void>;
}

export const FolderTree: React.FC<FolderTreeProps> = ({
  folders,
  bookmarks,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onDropBookmarkToFolder,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    'fld-tech': true,
    'fld-ai': true,
  });
  const [creatingParentId, setCreatingParentId] = useState<string | null | undefined>(undefined);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const countDirectAndNested = (folderId: string): number => {
    const childIds = folders.filter((f) => f.parentId === folderId).map((f) => f.id);
    const direct = bookmarks.filter((b) => b.folderId === folderId).length;
    return direct + childIds.reduce((acc, cid) => acc + countDirectAndNested(cid), 0);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await onCreateFolder(newFolderName.trim(), creatingParentId ?? null);
    setNewFolderName('');
    setCreatingParentId(undefined);
  };

  const handleRenameSubmit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editingName.trim()) return;
    await onRenameFolder(id, editingName.trim());
    setEditingFolderId(null);
  };

  const renderNodes = (parentId: string | null, depth: number) => {
    const children = folders.filter((f) => f.parentId === parentId);
    if (children.length === 0 && creatingParentId !== parentId) return null;

    return (
      <div className="space-y-0.5">
        {children.map((folder) => {
          const hasChildren = folders.some((f) => f.parentId === folder.id);
          const isExpanded = Boolean(expanded[folder.id]);
          const isSelected = selectedFolderId === folder.id;
          const count = countDirectAndNested(folder.id);

          return (
            <div key={folder.id}>
              {editingFolderId === folder.id ? (
                <form
                  onSubmit={(e) => handleRenameSubmit(e, folder.id)}
                  style={{ paddingLeft: `${depth * 14 + 8}px` }}
                  className="pr-2 py-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={() => setEditingFolderId(null)}
                    className="w-full px-2 py-1 text-xs rounded-md bg-white dark:bg-[#090F20] border border-[#1769FF] text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </form>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverFolderId(folder.id);
                  }}
                  onDragLeave={() => setDragOverFolderId(null)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setDragOverFolderId(null);
                    const bookmarkId = e.dataTransfer.getData('text/bookmark-id');
                    if (bookmarkId) {
                      await onDropBookmarkToFolder(bookmarkId, folder.id);
                    }
                  }}
                  style={{ paddingLeft: `${depth * 14 + 6}px` }}
                  className={`group flex items-center justify-between gap-1.5 pr-2 py-1.5 rounded-lg text-sm transition-colors ${
                    dragOverFolderId === folder.id
                      ? 'bg-[#1769FF]/15 text-[#1769FF] dark:text-[#00D9FF]'
                      : isSelected
                        ? 'bg-[#1769FF]/12 text-[#1769FF] dark:text-[#00D9FF] font-medium'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [folder.id]: !prev[folder.id] }))
                      }
                      className={`p-0.5 rounded hover:bg-slate-300/50 dark:hover:bg-slate-700/50 ${
                        hasChildren ? 'opacity-100' : 'opacity-30'
                      }`}
                      aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectFolder(folder.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <span className="truncate text-[13px]">{folder.name}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div className="hidden group-hover:flex items-center gap-0.5">
                      <button
                        type="button"
                        title="Add subfolder"
                        onClick={() => {
                          setExpanded((prev) => ({ ...prev, [folder.id]: true }));
                          setCreatingParentId(folder.id);
                          setNewFolderName('');
                        }}
                        className="p-1 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700/60 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        <FolderPlus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Rename folder"
                        onClick={() => {
                          setEditingFolderId(folder.id);
                          setEditingName(folder.name);
                        }}
                        className="p-1 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700/60 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {confirmDeleteId === folder.id ? (
                        <button
                          type="button"
                          title="Confirm delete folder"
                          onClick={() => {
                            void onDeleteFolder(folder.id, folder.name);
                            setConfirmDeleteId(null);
                          }}
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-600 text-white"
                        >
                          Delete?
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Delete folder"
                          onClick={() => setConfirmDeleteId(folder.id)}
                          className="p-1 rounded hover:bg-rose-500/15 text-slate-500 hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 group-hover:hidden">
                      {count}
                    </span>
                  </div>
                </div>
              )}

              {isExpanded && renderNodes(folder.id, depth + 1)}
            </div>
          );
        })}

        {creatingParentId === parentId && (
          <form
            onSubmit={handleCreateSubmit}
            style={{ paddingLeft: `${depth * 14 + 14}px` }}
            className="pr-2 py-1 flex items-center gap-1"
          >
            <input
              type="text"
              autoFocus
              placeholder="Folder name..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              className="w-full px-2 py-1 text-xs rounded-md bg-white dark:bg-[#090F20] border border-[#1769FF] text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <button
              type="submit"
              className="px-2 py-1 text-xs font-medium bg-[#1769FF] text-white rounded-md shrink-0"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setCreatingParentId(undefined)}
              className="px-1.5 py-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            >
              Cancel
            </button>
          </form>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Nested Folders
        </span>
        <button
          type="button"
          onClick={() => {
            setCreatingParentId(null);
            setNewFolderName('');
          }}
          title="New root folder"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#1769FF] dark:text-[#00D9FF] hover:underline"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          New
        </button>
      </div>
      {renderNodes(null, 0)}
    </div>
  );
};
