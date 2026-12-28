import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  FolderOpen,
  Plus,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ActivityItem } from '../api/client';
import type {
  Bookmark,
  FolderNode,
  OrganizationProposal,
  SmartRecommendation,
} from '../types/bookmark';
import type { AppRoute } from '../router';

interface DashboardOverviewProps {
  bookmarks: Bookmark[];
  folders: FolderNode[];
  recommendations: SmartRecommendation[];
  organizationProposals: OrganizationProposal[];
  activity: ActivityItem[];
  duplicatesCount: number;
  checkingLinks: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenAdd: () => void;
  onRunLinkCheck: () => Promise<void>;
  onDecideRecommendation: (id: string, decision: 'approve' | 'dismiss') => Promise<void>;
  onOpenBookmark: (bookmark: Bookmark) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  bookmarks,
  folders,
  recommendations,
  organizationProposals,
  activity,
  duplicatesCount,
  checkingLinks,
  onNavigate,
  onOpenAdd,
  onRunLinkCheck,
  onDecideRecommendation,
  onOpenBookmark,
}) => {
  const categoriesCount = new Set(
    bookmarks.map((b) => b.category).filter((c) => c && c !== 'Uncategorized')
  ).size;
  const favoritesCount = bookmarks.filter((b) => b.isFavorite).length;
  const uncategorizedCount = bookmarks.filter(
    (b) => !b.folderId || b.category === 'Uncategorized'
  ).length;
  const brokenBookmarks = bookmarks.filter(
    (b) => b.status === 'error' || b.status === 'unreachable'
  );
  const pendingRecommendations = recommendations.filter((r) => r.status === 'pending');
  const pendingOrganization = organizationProposals.filter((p) => p.status === 'pending');

  const stats = [
    {
      label: 'Total Bookmarks',
      value: bookmarks.length,
      detail: `${favoritesCount} favorites`,
      action: () => onNavigate('all'),
    },
    {
      label: 'Categories',
      value: categoriesCount,
      detail: `${folders.length} nested folders`,
      action: () => onNavigate('all'),
    },
    {
      label: 'Uncategorized',
      value: uncategorizedCount,
      detail: 'Needs folder review',
      action: () => onNavigate('uncategorized'),
    },
    {
      label: 'Pending AI Insights',
      value: pendingRecommendations.length + pendingOrganization.length,
      detail: `${duplicatesCount} duplicate groups`,
      action: () => onNavigate('discovery'),
    },
  ];

  return (
    <div className="space-y-8">
      {/* KPI strip */}
      <section aria-label="Library overview metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <button
            key={stat.label}
            type="button"
            onClick={stat.action}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {stat.label}
            </p>
            <p className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {stat.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stat.detail}
            </p>
          </button>
        ))}
      </section>

      {/* Broken link notification if any exist */}
      {brokenBookmarks.length > 0 && (
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-rose-500/8 border border-rose-500/25">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {brokenBookmarks.length} Problematic {brokenBookmarks.length === 1 ? 'Link' : 'Links'} Detected
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                LinkSpace AI never deletes broken bookmarks automatically. Review affected sites in Smart Collections.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('smart')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 whitespace-nowrap shrink-0"
          >
            Review Broken Links
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Quick Actions + Recent Bookmarks & Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Quick Shortcuts */}
          <section className="p-5 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quick Workflows
            </h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={onOpenAdd}
                className="flex items-center gap-2.5 p-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] text-left transition-colors"
              >
                <Plus className="w-4 h-4 text-[#1769FF] shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Save Website
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Auto-tag & summarize
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('import-export')}
                className="flex items-center gap-2.5 p-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] text-left transition-colors"
              >
                <Upload className="w-4 h-4 text-[#00D9FF] shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Import Browser
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Chrome / Firefox HTML
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={onRunLinkCheck}
                disabled={checkingLinks}
                className="flex items-center gap-2.5 p-3.5 rounded-lg border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] text-left transition-colors disabled:opacity-50"
              >
                <Activity className="w-4 h-4 text-[#925CFF] shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {checkingLinks ? 'Checking Links...' : 'Check Link Health'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Detect redirects & errors
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Recently Saved */}
          <section className="p-5 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recently Saved Bookmarks
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('recent')}
                className="text-xs font-medium text-[#1769FF] dark:text-[#00D9FF] hover:underline"
              >
                View all
              </button>
            </div>

            {bookmarks.length === 0 ? (
              <div className="py-10 text-center">
                <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No bookmarks saved yet. Add your first URL to begin organizing.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-[#1E2B4D]">
                {bookmarks.slice(0, 5).map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => onOpenBookmark(bm)}
                    className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {bm.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {bm.category} {bm.subcategory ? `/ ${bm.subcategory}` : ''} ·{' '}
                        {new URL(bm.url).hostname.replace(/^www\./, '')}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {new Date(bm.createdAt).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column: Pending AI Recommendations & Activity */}
        <div className="space-y-6">
          <section className="p-5 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#925CFF]" />
                Pending AI Suggestions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('discovery')}
                className="text-xs font-medium text-[#1769FF] dark:text-[#00D9FF] hover:underline"
              >
                Open Discovery
              </button>
            </div>

            {pendingRecommendations.length === 0 && pendingOrganization.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                No pending organization suggestions. Open AI Discovery to review categories, tags, folders, and summaries before anything changes.
              </p>
            ) : (
              <>
              {pendingOrganization.slice(0, 2).map((proposal) => (
                <div
                  key={proposal.id}
                  className="mt-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D]"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Organize {proposal.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {proposal.reason}
                  </p>
                </div>
              ))}
              <div className="mt-3 space-y-3">
                {pendingRecommendations.slice(0, 3).map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D]"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {rec.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {rec.reason}
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDecideRecommendation(rec.id, 'approve')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-[#1769FF] text-white hover:bg-[#1458d6]"
                      >
                        <Check className="w-3 h-3" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideRecommendation(rec.id, 'dismiss')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                      >
                        <X className="w-3 h-3" />
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              </>
            )}
          </section>

          <section className="p-5 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Activity
            </h2>
            <div className="mt-3 space-y-3">
              {activity.slice(0, 6).map((item) => (
                <div key={item.id} className="text-xs">
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {item.action}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 truncate">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
