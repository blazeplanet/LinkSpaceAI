export type BookmarkStatus = 'ok' | 'redirect' | 'error' | 'unreachable' | 'unchecked';

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  normalizedUrl: string;
  favicon: string;
  description: string;
  aiSummary: string;
  category: string;
  subcategory: string;
  folderId: string | null;
  tags: string[];
  isFavorite: boolean;
  status: BookmarkStatus;
  httpStatus: number | null;
  redirectUrl: string | null;
  lastCheckedAt: string | null;
  notes: string;
  visitCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FolderNode {
  id: string;
  name: string;
  parentId: string | null;
  category: string | null;
  createdAt: string;
}

export interface SmartRecommendation {
  id: string;
  type: 'move_folder' | 'new_folder' | 'consolidate_folders' | 'recategorize';
  title: string;
  reason: string;
  bookmarkIds: string[];
  targetFolderId: string | null;
  suggestedFolderName: string;
  suggestedCategory: string;
  suggestedSubcategory: string;
  status: 'pending' | 'approved' | 'dismissed';
  createdAt: string;
}

export interface UserSettings {
  theme: 'dark' | 'light';
  defaultView: 'grid' | 'list';
  autoAnalyzeOnAdd: boolean;
  linkCheckTimeoutMs: number;
}

export type OrganizationSource = 'ai' | 'fallback';

export interface OrganizationProposal {
  id: string;
  bookmarkId: string;
  title: string;
  reason: string;
  currentCategory: string;
  currentSubcategory: string;
  currentFolderId: string | null;
  currentTags: string[];
  suggestedCategory: string;
  suggestedSubcategory: string;
  suggestedFolderId: string | null;
  suggestedNewFolderName: string | null;
  suggestedTags: string[];
  suggestedSummary: string;
  source: OrganizationSource;
  status: 'pending' | 'approved' | 'dismissed';
  createdAt: string;
}

export interface LinkSpaceDatabase {
  bookmarks: Bookmark[];
  folders: FolderNode[];
  recommendations: SmartRecommendation[];
  organizationProposals: OrganizationProposal[];
  settings: UserSettings;
  activity: ActivityItem[];
}

export interface ActivityItem {
  id: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface DuplicateGroup {
  normalizedUrl: string;
  bookmarks: Bookmark[];
}

export interface ImportPreviewItem {
  tempId: string;
  title: string;
  url: string;
  normalizedUrl: string;
  folderPath: string[];
  tags: string[];
  isDuplicate: boolean;
  existingBookmarkId: string | null;
  createdAt: string;
}
