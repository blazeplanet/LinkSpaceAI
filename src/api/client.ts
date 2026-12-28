import type {
  ActivityItem,
  Bookmark,
  DuplicateGroup,
  FolderNode,
  ImportPreviewItem,
  LinkSpaceDatabase,
  OrganizationProposal,
  SmartRecommendation,
  UserSettings,
} from '../types/bookmark';

export interface WorkspaceResponse extends LinkSpaceDatabase {
  duplicatesCount: number;
  geminiConfigured: boolean;
  claimedLegacyLibrary?: boolean;
}

export interface PreviewBookmarkResponse {
  url: string;
  normalizedUrl: string;
  title: string;
  description: string;
  favicon: string;
  httpStatus: number;
  existingDuplicateId: string | null;
  existingDuplicateTitle: string | null;
  aiSuggestion: {
    category: string;
    subcategory: string;
    tags: string[];
    aiSummary: string;
    suggestedFolderId: string | null;
    suggestedNewFolderName: string | null;
    source?: 'ai' | 'fallback';
  } | null;
  metadataWarning: string | null;
  aiWarning: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  claimedLegacyLibrary: boolean;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getMe: () => requestJson<{ user: AuthUser }>('/api/auth/me'),

  signUp: (payload: { name: string; email: string; password: string }) =>
    requestJson<{
      user: AuthUser;
      claimedLegacyLibrary: boolean;
      claimedBookmarkCount: number;
    }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  signIn: (payload: { email: string; password: string }) =>
    requestJson<{ user: AuthUser }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  signOut: () =>
    requestJson<{ ok: boolean }>('/api/auth/signout', {
      method: 'POST',
    }),

  getWorkspace: () => requestJson<WorkspaceResponse>('/api/workspace'),

  getHealth: () =>
    requestJson<{
      ok: boolean;
      service: string;
      geminiConfigured: boolean;
      signedIn: boolean;
      bookmarkCount: number;
      folderCount: number;
      timestamp: string;
    }>('/api/health'),

  previewBookmark: (url: string, runAi = true) =>
    requestJson<PreviewBookmarkResponse>('/api/bookmarks/preview', {
      method: 'POST',
      body: JSON.stringify({ url, runAi }),
    }),

  createBookmark: (payload: Partial<Bookmark> & { newFolderName?: string }) =>
    requestJson<Bookmark>('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateBookmark: (id: string, updates: Partial<Bookmark>) =>
    requestJson<Bookmark>(`/api/bookmarks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  deleteBookmark: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/bookmarks/${id}`, {
      method: 'DELETE',
    }),

  recordVisit: (id: string) =>
    requestJson<{ visitCount: number }>(`/api/bookmarks/${id}/visit`, {
      method: 'POST',
    }),

  bulkBookmarks: (payload: {
    action: 'delete' | 'move_folder' | 'add_tag' | 'favorite' | 'unfavorite';
    bookmarkIds: string[];
    folderId?: string | null;
    tag?: string;
  }) =>
    requestJson<{ ok: boolean }>('/api/bookmarks/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  regenerateSummary: (id: string) =>
    requestJson<Bookmark>(`/api/bookmarks/${id}/summarize`, {
      method: 'POST',
    }),

  semanticSearch: (query: string) =>
    requestJson<{
      bookmarkIds: string[];
      explanation: string;
      source?: 'embeddings' | 'ai' | 'local';
      warning?: string | null;
    }>('/api/ai/search', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  generateRecommendations: () =>
    requestJson<SmartRecommendation[]>('/api/ai/recommendations', {
      method: 'POST',
    }),

  organizeLibrary: () =>
    requestJson<{
      proposals: OrganizationProposal[];
      scannedCount: number;
      usedFallback: boolean;
      warning: string | null;
    }>('/api/ai/organize', {
      method: 'POST',
    }),

  decideOrganization: (id: string, decision: 'approve' | 'dismiss') =>
    requestJson<{ ok: boolean }>(`/api/ai/organize/${id}/${decision}`, {
      method: 'POST',
    }),

  decideRecommendation: (id: string, decision: 'approve' | 'dismiss') =>
    requestJson<{ ok: boolean }>(`/api/recommendations/${id}/${decision}`, {
      method: 'POST',
    }),

  createFolder: (payload: { name: string; parentId?: string | null; category?: string | null }) =>
    requestJson<FolderNode>('/api/folders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateFolder: (id: string, payload: { name?: string; parentId?: string | null; category?: string | null }) =>
    requestJson<FolderNode>(`/api/folders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteFolder: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/folders/${id}`, {
      method: 'DELETE',
    }),

  mergeFolders: (sourceFolderId: string, targetFolderId: string) =>
    requestJson<{ ok: boolean }>('/api/folders/merge', {
      method: 'POST',
      body: JSON.stringify({ sourceFolderId, targetFolderId }),
    }),

  checkLinks: (bookmarkIds?: string[]) =>
    requestJson<{ checkedCount: number }>('/api/check-links', {
      method: 'POST',
      body: JSON.stringify({ bookmarkIds }),
    }),

  getDuplicates: () => requestJson<DuplicateGroup[]>('/api/duplicates'),

  mergeDuplicates: (primaryId: string, duplicateIds: string[]) =>
    requestJson<{ ok: boolean }>('/api/duplicates/merge', {
      method: 'POST',
      body: JSON.stringify({ primaryId, duplicateIds }),
    }),

  previewHtmlImport: (html: string) =>
    requestJson<{ totalFound: number; duplicatesFound: number; items: ImportPreviewItem[] }>(
      '/api/import/html/preview',
      {
        method: 'POST',
        body: JSON.stringify({ html }),
      }
    ),

  commitHtmlImport: (items: ImportPreviewItem[], skipDuplicates: boolean) =>
    requestJson<{ importedCount: number }>('/api/import/html/commit', {
      method: 'POST',
      body: JSON.stringify({ items, skipDuplicates }),
    }),

  restoreBackup: (backup: unknown, mode: 'merge' | 'replace') =>
    requestJson<{ ok: boolean }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ backup, mode }),
    }),

  updateSettings: (settings: Partial<UserSettings>) =>
    requestJson<UserSettings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),
};

export type { ActivityItem };
