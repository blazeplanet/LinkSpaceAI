import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bookmark as BookmarkIcon,
  Clock,
  FolderInput,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  List,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Server,
  Settings,
  Sparkles,
  Star,
  Sun,
  Tag,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { api, type ActivityItem, type AuthUser } from './api/client';
import { pathnameForRoute, routeFromPathname, type AppRoute } from './router';
import { LinkSpaceLogo } from './components/LinkSpaceLogo';
import { FolderTree } from './components/FolderTree';
import { BookmarkCard } from './components/BookmarkCard';
import { AddBookmarkModal } from './components/AddBookmarkModal';
import { BookmarkDetailDrawer } from './components/BookmarkDetailDrawer';
import { DashboardOverview } from './components/DashboardOverview';
import { DiscoveryView } from './components/DiscoveryView';
import { ImportExportView } from './components/ImportExportView';
import { ApiStatusView } from './components/ApiStatusView';
import { SettingsView } from './components/SettingsView';
import { AuthScreen } from './components/AuthScreen';
import type {
  Bookmark,
  FolderNode,
  OrganizationProposal,
  SmartRecommendation,
  UserSettings,
} from './types/bookmark';
import { nestedFolderOptionLabel } from './lib/folderPath';

type SmartCollectionKey =
  | 'recently_added'
  | 'favorites'
  | 'ai_tools'
  | 'most_visited'
  | 'broken_links'
  | 'uncategorized';

export function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    routeFromPathname(window.location.pathname)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [folders, setFolders] = useState<FolderNode[]>([]);
  const [recommendations, setRecommendations] = useState<SmartRecommendation[]>([]);
  const [organizationProposals, setOrganizationProposals] = useState<OrganizationProposal[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [duplicatesCount, setDuplicatesCount] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [settings, setSettings] = useState<UserSettings>({
    theme: 'dark',
    defaultView: 'grid',
    autoAnalyzeOnAdd: true,
    linkCheckTimeoutMs: 5500,
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [libraryNotice, setLibraryNotice] = useState<string | null>(null);

  // Filters, search, sorting, selection
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'title' | 'visits'>('newest');
  const [smartCollection, setSmartCollection] = useState<SmartCollectionKey>('ai_tools');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'keyword' | 'ai'>('keyword');
  const [aiSearchIds, setAiSearchIds] = useState<string[] | null>(null);
  const [aiSearchExplanation, setAiSearchExplanation] = useState<string | null>(null);
  const [aiSearchError, setAiSearchError] = useState<string | null>(null);
  const [aiSearchSource, setAiSearchSource] = useState<'embeddings' | 'ai' | 'local' | null>(null);
  const [searchingAi, setSearchingAi] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkFolderTarget, setBulkFolderTarget] = useState<string>('');
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [detailBookmark, setDetailBookmark] = useState<Bookmark | null>(null);
  const [checkingLinks, setCheckingLinks] = useState(false);

  const refreshWorkspace = async () => {
    try {
      const data = await api.getWorkspace();
      setBookmarks(data.bookmarks);
      setFolders(data.folders);
      setRecommendations(data.recommendations);
      setOrganizationProposals(data.organizationProposals || []);
      setActivity(data.activity);
      setDuplicatesCount(data.duplicatesCount);
      setGeminiConfigured(data.geminiConfigured);
      setSettings(data.settings);
      setViewMode(data.settings.defaultView);
      setLoadError(null);

      // Refresh open detail drawer if active
      setDetailBookmark((prev) =>
        prev ? data.bookmarks.find((b) => b.id === prev.id) || null : null
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    api
      .getMe()
      .then((result) => {
        if (!cancelled) setUser(result.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    refreshWorkspace();
  }, [user]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(routeFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const navigate = (nextRoute: AppRoute, clearFolder = true) => {
    setRoute(nextRoute);
    if (clearFolder) setSelectedFolderId(null);
    setSelectedIds([]);
    setMobileMenuOpen(false);
    const targetPath = pathnameForRoute(nextRoute);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };

  const toggleTheme = async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    setSettings((prev) => ({ ...prev, theme: nextTheme }));
    try {
      await api.updateSettings({ theme: nextTheme });
    } catch {
      // ignore transient save error
    }
  };

  const folderNameMap = useMemo(() => {
    const map = new Map<string, string>();
    folders.forEach((f) => map.set(f.id, f.name));
    return map;
  }, [folders]);

  const categories = useMemo(() => {
    return Array.from(new Set(bookmarks.map((b) => b.category).filter(Boolean))).sort();
  }, [bookmarks]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    bookmarks.forEach((b) => b.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [bookmarks]);

  const getDescendantFolderIds = (rootId: string): Set<string> => {
    const result = new Set<string>([rootId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
          result.add(f.id);
          added = true;
        }
      }
    }
    return result;
  };

  const resetAiSearchUi = () => {
    setAiSearchIds(null);
    setAiSearchExplanation(null);
    setAiSearchSource(null);
    setAiSearchError(null);
  };

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiSearchError(null);
    if (!searchQuery.trim()) {
      resetAiSearchUi();
      return;
    }

    setSelectedFolderId(null);
    if (route === 'dashboard' || route === 'discovery' || route === 'import-export' || route === 'api-status' || route === 'settings') {
      navigate('all');
    }

    if (searchMode === 'ai') {
      setSearchingAi(true);
      try {
        const res = await api.semanticSearch(searchQuery.trim());
        setAiSearchIds(res.bookmarkIds);
        setAiSearchExplanation(res.explanation);
        setAiSearchSource(res.source || 'local');
        setAiSearchError(res.warning || null);
      } catch (err) {
        resetAiSearchUi();
        setAiSearchError(
          err instanceof Error
            ? `${err.message} Showing keyword matches instead.`
            : 'Semantic search unavailable. Showing keyword matches.'
        );
      } finally {
        setSearchingAi(false);
      }
    } else {
      resetAiSearchUi();
    }
  };

  const filteredBookmarks = useMemo(() => {
    let list = [...bookmarks];

    // Route-level filtering
    if (route === 'favorites') {
      list = list.filter((b) => b.isFavorite);
    } else if (route === 'recent') {
      const weekAgo = Date.now() - 7 * 86400_000;
      list = list.filter((b) => new Date(b.createdAt).getTime() >= weekAgo);
    } else if (route === 'uncategorized') {
      list = list.filter((b) => !b.folderId || b.category === 'Uncategorized');
    } else if (route === 'smart') {
      switch (smartCollection) {
        case 'favorites':
          list = list.filter((b) => b.isFavorite);
          break;
        case 'recently_added':
          list = [...list].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          break;
        case 'ai_tools':
          list = list.filter(
            (b) =>
              b.category.toLowerCase().includes('artificial intelligence') ||
              b.tags.some((t) => t.includes('ai'))
          );
          break;
        case 'most_visited':
          list = [...list].sort((a, b) => b.visitCount - a.visitCount);
          break;
        case 'broken_links':
          list = list.filter((b) => b.status === 'error' || b.status === 'unreachable');
          break;
        case 'uncategorized':
          list = list.filter((b) => !b.folderId || b.category === 'Uncategorized');
          break;
      }
    }

    // Folder filter
    if (selectedFolderId) {
      const allowedFolders = getDescendantFolderIds(selectedFolderId);
      list = list.filter((b) => b.folderId && allowedFolders.has(b.folderId));
    }

    // Category, Tag, Status filters
    if (selectedCategory !== 'all') {
      list = list.filter((b) => b.category === selectedCategory);
    }
    if (selectedTag !== 'all') {
      list = list.filter((b) => b.tags.includes(selectedTag));
    }
    if (selectedStatus !== 'all') {
      list = list.filter((b) => b.status === selectedStatus);
    }

    // Search filter
    if (aiSearchIds !== null && searchQuery.trim()) {
      const idRank = new Map(aiSearchIds.map((id, idx) => [id, idx]));
      list = list
        .filter((b) => idRank.has(b.id))
        .sort((a, b) => (idRank.get(a.id) ?? 999) - (idRank.get(b.id) ?? 999));
      return list;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.url.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q) ||
          b.aiSummary.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q) ||
          b.subcategory.toLowerCase().includes(q) ||
          b.tags.some((t) => t.includes(q))
      );
    }

    // Sorting
    if (sortBy === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'visits') {
      list.sort((a, b) => b.visitCount - a.visitCount);
    } else {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    return list;
  }, [
    bookmarks,
    folders,
    route,
    smartCollection,
    selectedFolderId,
    selectedCategory,
    selectedTag,
    selectedStatus,
    searchQuery,
    aiSearchIds,
    sortBy,
  ]);

  const handleToggleFavorite = async (bookmark: Bookmark) => {
    try {
      await api.updateBookmark(bookmark.id, { isFavorite: !bookmark.isFavorite });
      await refreshWorkspace();
    } catch {
      // ignore
    }
  };

  const handleRunLinkCheck = async (ids?: string[]) => {
    setCheckingLinks(true);
    try {
      await api.checkLinks(ids);
      await refreshWorkspace();
    } finally {
      setCheckingLinks(false);
    }
  };

  const handleBulkMove = async () => {
    if (selectedIds.length === 0) return;
    await api.bulkBookmarks({
      action: 'move_folder',
      bookmarkIds: selectedIds,
      folderId: bulkFolderTarget || null,
    });
    setSelectedIds([]);
    await refreshWorkspace();
  };

  const handleBulkAddTag = async () => {
    if (selectedIds.length === 0 || !bulkTagInput.trim()) return;
    await api.bulkBookmarks({
      action: 'add_tag',
      bookmarkIds: selectedIds,
      tag: bulkTagInput.trim(),
    });
    setBulkTagInput('');
    setSelectedIds([]);
    await refreshWorkspace();
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    await api.bulkBookmarks({ action: 'delete', bookmarkIds: selectedIds });
    setSelectedIds([]);
    setConfirmBulkDelete(false);
    await refreshWorkspace();
  };

  const navItems: Array<{
    id: AppRoute;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'all',
      label: 'All Bookmarks',
      icon: <BookmarkIcon className="w-4 h-4" />,
      count: bookmarks.length,
    },
    {
      id: 'favorites',
      label: 'Favorites',
      icon: <Star className="w-4 h-4" />,
      count: bookmarks.filter((b) => b.isFavorite).length,
    },
    { id: 'recent', label: 'Recently Added', icon: <Clock className="w-4 h-4" /> },
    {
      id: 'uncategorized',
      label: 'Uncategorized',
      icon: <Inbox className="w-4 h-4" />,
      count: bookmarks.filter((b) => !b.folderId || b.category === 'Uncategorized').length,
    },
    { id: 'smart', label: 'Smart Collections', icon: <Wand2 className="w-4 h-4" /> },
    {
      id: 'discovery',
      label: 'AI Discovery',
      icon: <Sparkles className="w-4 h-4" />,
      count:
        recommendations.filter((r) => r.status === 'pending').length +
        organizationProposals.filter((p) => p.status === 'pending').length +
        duplicatesCount,
    },
    { id: 'import-export', label: 'Import & Backup', icon: <Upload className="w-4 h-4" /> },
    { id: 'api-status', label: 'Service Status', icon: <Server className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const pageTitle = (() => {
    if (selectedFolderId) {
      return folderNameMap.get(selectedFolderId) || 'Folder';
    }
    return navItems.find((n) => n.id === route)?.label || 'Dashboard';
  })();

  const isBookmarkListView =
    route === 'all' ||
    route === 'favorites' ||
    route === 'recent' ||
    route === 'uncategorized' ||
    route === 'smart' ||
    Boolean(selectedFolderId);

  const handleAuthenticated = (nextUser: AuthUser, notice?: string | null) => {
    setUser(nextUser);
    setLibraryNotice(notice || null);
    setLoadError(null);
  };

  const handleSignOut = async () => {
    try {
      await api.signOut();
    } catch {
      // Clear local state even if the network request fails.
    }
    setUser(null);
    setBookmarks([]);
    setFolders([]);
    setRecommendations([]);
    setOrganizationProposals([]);
    setActivity([]);
    setDetailBookmark(null);
    setLibraryNotice(null);
    setSelectedFolderId(null);
    setSelectedIds([]);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#090F20] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#1769FF]" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090F20] text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[264px] shrink-0 bg-white dark:bg-[#0C142B] border-r border-slate-200 dark:border-[#1E2B4D] flex flex-col transition-transform duration-150 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-[#1E2B4D] shrink-0">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="focus:outline-none"
          >
            <LinkSpaceLogo />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          <nav aria-label="Main navigation" className="space-y-0.5">
            {navItems.map((item) => {
              const active = route === item.id && !selectedFolderId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                    active
                      ? 'bg-[#1769FF]/12 text-[#1769FF] dark:text-[#00D9FF] font-medium'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sm:hidden px-1">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-[#1E2B4D]">
            <FolderTree
              folders={folders}
              bookmarks={bookmarks}
              selectedFolderId={selectedFolderId}
              onSelectFolder={(fid) => {
                setSelectedFolderId(fid);
                setRoute('all');
                setMobileMenuOpen(false);
              }}
              onCreateFolder={async (name, parentId) => {
                await api.createFolder({ name, parentId });
                await refreshWorkspace();
              }}
              onRenameFolder={async (id, name) => {
                await api.updateFolder(id, { name });
                await refreshWorkspace();
              }}
              onDeleteFolder={async (id) => {
                await api.deleteFolder(id);
                if (selectedFolderId === id) setSelectedFolderId(null);
                await refreshWorkspace();
              }}
              onDropBookmarkToFolder={async (bookmarkId, folderId) => {
                await api.updateBookmark(bookmarkId, { folderId });
                await refreshWorkspace();
              }}
            />
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/95 dark:bg-[#090F20]/95 backdrop-blur-sm border-b border-slate-200 dark:border-[#1E2B4D] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                Library
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <form
            onSubmit={handleRunSearch}
            className="hidden md:flex items-center flex-1 max-w-lg mx-4 rounded-lg bg-slate-100 dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] focus-within:border-[#1769FF] px-2.5 py-1.5 gap-2"
          >
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder={
                searchMode === 'ai'
                  ? 'Ask AI: "Show tools for web security"...'
                  : 'Search bookmarks, URLs, summaries, tags...'
              }
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) {
                  resetAiSearchUi();
                }
              }}
              className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
            />
            <div className="flex items-center gap-0.5 bg-white dark:bg-[#090F20] p-0.5 rounded-md border border-slate-200 dark:border-[#1E2B4D] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSearchMode('keyword');
                  resetAiSearchUi();
                }}
                className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                  searchMode === 'keyword'
                    ? 'bg-slate-900 dark:bg-[#1769FF] text-white'
                    : 'text-slate-500'
                }`}
              >
                Keyword
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('ai')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded ${
                  searchMode === 'ai'
                    ? 'bg-[#925CFF] text-white'
                    : 'text-slate-500'
                }`}
              >
                {searchingAi ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : null}
                AI
              </button>
            </div>
          </form>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark or light theme"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Bookmark
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-1">
              <div className="text-right min-w-0">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate max-w-[140px]">
                  {user.name}
                </p>
                <p className="text-[11px] text-slate-400 truncate max-w-[140px]">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Search Bar */}
        <div className="md:hidden px-4 pt-3">
          <form
            onSubmit={handleRunSearch}
            className="flex items-center rounded-lg bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] px-3 py-2 gap-2"
          >
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="Search bookmarks or ask AI..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setSearchMode(searchMode === 'ai' ? 'keyword' : 'ai');
                resetAiSearchUi();
              }}
              className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                searchMode === 'ai' ? 'bg-[#925CFF] text-white' : 'bg-slate-900 dark:bg-[#1769FF] text-white'
              }`}
            >
              {searchMode === 'ai' ? 'AI' : 'Keyword'}
            </button>
          </form>
        </div>

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {libraryNotice && (
            <div className="mb-4 p-3 rounded-xl bg-[#1769FF]/10 border border-[#1769FF]/20 text-xs text-slate-700 dark:text-slate-200 flex items-start justify-between gap-3">
              <p>{libraryNotice}</p>
              <button
                type="button"
                onClick={() => setLibraryNotice(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] animate-pulse"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="p-6 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-600 dark:text-rose-300">
              {loadError}
            </div>
          ) : route === 'dashboard' && !selectedFolderId ? (
            <DashboardOverview
              bookmarks={bookmarks}
              folders={folders}
              recommendations={recommendations}
              organizationProposals={organizationProposals}
              activity={activity}
              duplicatesCount={duplicatesCount}
              checkingLinks={checkingLinks}
              onNavigate={(r) => navigate(r)}
              onOpenAdd={() => setShowAddModal(true)}
              onRunLinkCheck={() => handleRunLinkCheck()}
              onDecideRecommendation={async (id, decision) => {
                await api.decideRecommendation(id, decision);
                await refreshWorkspace();
              }}
              onOpenBookmark={(bm) => setDetailBookmark(bm)}
            />
          ) : route === 'discovery' ? (
            <DiscoveryView
              bookmarks={bookmarks}
              folders={folders}
              recommendations={recommendations}
              organizationProposals={organizationProposals}
              geminiConfigured={geminiConfigured}
              onRefresh={refreshWorkspace}
            />
          ) : route === 'import-export' ? (
            <ImportExportView onRefresh={refreshWorkspace} />
          ) : route === 'api-status' ? (
            <ApiStatusView />
          ) : route === 'settings' ? (
            <SettingsView
              settings={settings}
              user={user}
              onSignOut={handleSignOut}
              onUpdateSettings={(next) => {
                setSettings(next);
                setViewMode(next.defaultView);
              }}
            />
          ) : (
            <div className="space-y-5">
              {/* Smart Collection Sub-Tabs */}
              {route === 'smart' && !selectedFolderId && (
                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
                  {(
                    [
                      { key: 'ai_tools', label: 'AI Tools' },
                      { key: 'recently_added', label: 'Recently Added' },
                      { key: 'favorites', label: 'Favorites' },
                      { key: 'most_visited', label: 'Most Visited' },
                      { key: 'broken_links', label: 'Broken Links' },
                      { key: 'uncategorized', label: 'Uncategorized' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setSmartCollection(tab.key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        smartCollection === tab.key
                          ? 'bg-white dark:bg-[#1769FF] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}

              {/* AI search explanation or fallback notice */}
              {aiSearchExplanation && (
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#925CFF]/10 border border-[#925CFF]/30 text-xs text-slate-800 dark:text-slate-200">
                  <span>
                    <strong>
                      {aiSearchSource === 'embeddings'
                        ? 'Embedding Search:'
                        : aiSearchSource === 'ai'
                          ? 'AI Semantic Search:'
                          : 'Local Meaning Search:'}
                    </strong>{' '}
                    {aiSearchExplanation}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      resetAiSearchUi();
                      setSearchQuery('');
                    }}
                    className="text-xs font-medium text-[#1769FF] dark:text-[#00D9FF] hover:underline shrink-0"
                  >
                    Clear search
                  </button>
                </div>
              )}

              {aiSearchError && (
                <div className="flex items-start justify-between gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
                  <span>{aiSearchError}</span>
                  <button
                    type="button"
                    onClick={() => setAiSearchError(null)}
                    className="text-xs font-medium hover:underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Filter & View Toolbar */}
              {isBookmarkListView && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      aria-label="Filter by category"
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedTag}
                      onChange={(e) => setSelectedTag(e.target.value)}
                      aria-label="Filter by tag"
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">All Tags</option>
                      {allTags.map((tag) => (
                        <option key={tag} value={tag}>
                          #{tag}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedStatus}
                      onChange={(e) => setSelectedStatus(e.target.value)}
                      aria-label="Filter by website status"
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">All Link Statuses</option>
                      <option value="ok">Reachable</option>
                      <option value="redirect">Redirect</option>
                      <option value="error">HTTP Error</option>
                      <option value="unreachable">Unreachable</option>
                      <option value="unchecked">Not Checked</option>
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'newest' | 'title' | 'visits')}
                      aria-label="Sort bookmarks"
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] text-slate-700 dark:text-slate-200"
                    >
                      <option value="newest">Newest First</option>
                      <option value="title">Title (A–Z)</option>
                      <option value="visits">Most Visited</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleRunLinkCheck(filteredBookmarks.map((b) => b.id))
                      }
                      disabled={checkingLinks || filteredBookmarks.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E2B4D] bg-white dark:bg-[#101933] hover:border-[#1769FF] text-slate-700 dark:text-slate-200 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {checkingLinks ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Activity className="w-3.5 h-3.5" />
                      )}
                      Check Links
                    </button>

                    <div className="flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Grid view"
                        className={`p-1.5 rounded-md ${
                          viewMode === 'grid'
                            ? 'bg-white dark:bg-[#1769FF] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        aria-label="List view"
                        className={`p-1.5 rounded-md ${
                          viewMode === 'list'
                            ? 'bg-white dark:bg-[#1769FF] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Bulk Selection Toolbar */}
              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#1769FF]/10 border border-[#1769FF]/30">
                  <div className="flex items-center gap-3 text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                    <span>{selectedIds.length} selected</span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-slate-500 hover:underline"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={bulkFolderTarget}
                      onChange={(e) => setBulkFolderTarget(e.target.value)}
                      className="px-2 py-1 text-xs rounded-md bg-white dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D]"
                    >
                      <option value="">Uncategorized</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {nestedFolderOptionLabel(folders, f)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleBulkMove}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF]"
                    >
                      <FolderInput className="w-3 h-3" />
                      Move
                    </button>

                    <input
                      type="text"
                      placeholder="Add tag..."
                      value={bulkTagInput}
                      onChange={(e) => setBulkTagInput(e.target.value)}
                      className="w-24 px-2 py-1 text-xs rounded-md bg-white dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D]"
                    />
                    <button
                      type="button"
                      onClick={handleBulkAddTag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF]"
                    >
                      <Tag className="w-3 h-3" />
                      Tag
                    </button>

                    {!confirmBulkDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmBulkDelete(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleBulkDelete}
                          className="px-2.5 py-1 text-xs font-medium rounded-md bg-rose-600 text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBulkDelete(false)}
                          className="px-2 py-1 text-xs text-slate-500"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Bookmarks Grid / List */}
              {filteredBookmarks.length === 0 ? (
                <div className="p-12 text-center rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    No matching bookmarks found
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Adjust your active filters or save a new website to this collection.
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-3">
                    {(selectedCategory !== 'all' ||
                      selectedTag !== 'all' ||
                      selectedStatus !== 'all' ||
                      searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('all');
                          setSelectedTag('all');
                          setSelectedStatus('all');
                          setSearchQuery('');
                          setAiSearchIds(null);
                          setAiSearchExplanation(null);
                        }}
                        className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF]"
                      >
                        Reset Filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAddModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Bookmark
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={
                    viewMode === 'grid'
                      ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
                      : 'space-y-2.5'
                  }
                >
                  {filteredBookmarks.map((bm) => (
                    <BookmarkCard
                      key={bm.id}
                      bookmark={bm}
                      folderName={bm.folderId ? folderNameMap.get(bm.folderId) || null : null}
                      viewMode={viewMode}
                      selected={selectedIds.includes(bm.id)}
                      onToggleSelect={(id) =>
                        setSelectedIds((prev) =>
                          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                        )
                      }
                      onToggleFavorite={handleToggleFavorite}
                      onOpenDetail={(b) => setDetailBookmark(b)}
                      onOpenExternal={async (b) => {
                        try {
                          await api.recordVisit(b.id);
                          await refreshWorkspace();
                        } catch {
                          // ignore
                        }
                      }}
                      onSelectTag={(tag) => setSelectedTag(tag)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {showAddModal && (
        <AddBookmarkModal
          folders={folders}
          autoAnalyze={settings.autoAnalyzeOnAdd}
          onClose={() => setShowAddModal(false)}
          onSaved={refreshWorkspace}
        />
      )}

      {detailBookmark && (
        <BookmarkDetailDrawer
          bookmark={detailBookmark}
          folders={folders}
          onClose={() => setDetailBookmark(null)}
          onUpdated={refreshWorkspace}
        />
      )}
    </div>
  );
}

export default App;
