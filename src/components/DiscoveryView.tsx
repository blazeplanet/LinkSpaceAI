import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  FolderGit2,
  Loader2,
  Merge,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  Bookmark,
  DuplicateGroup,
  FolderNode,
  OrganizationProposal,
  SmartRecommendation,
} from '../types/bookmark';
import { folderPathLabel, nestedFolderOptionLabel } from '../lib/folderPath';

interface DiscoveryViewProps {
  bookmarks: Bookmark[];
  folders: FolderNode[];
  recommendations: SmartRecommendation[];
  organizationProposals: OrganizationProposal[];
  geminiConfigured: boolean;
  onRefresh: () => Promise<void>;
}

export const DiscoveryView: React.FC<DiscoveryViewProps> = ({
  bookmarks,
  folders,
  recommendations,
  organizationProposals,
  geminiConfigured,
  onRefresh,
}) => {
  const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);
  const [selectedPrimaryByGroup, setSelectedPrimaryByGroup] = useState<Record<string, string>>({});
  const [scanningAi, setScanningAi] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [organizeWarning, setOrganizeWarning] = useState<string | null>(null);
  const [mergingGroup, setMergingGroup] = useState<string | null>(null);
  const [sourceFolderId, setSourceFolderId] = useState('');
  const [targetFolderId, setTargetFolderId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDuplicates = async () => {
    try {
      const groups = await api.getDuplicates();
      setDuplicates(groups);
      const defaults: Record<string, string> = {};
      groups.forEach((g) => {
        if (g.bookmarks[0]) defaults[g.normalizedUrl] = g.bookmarks[0].id;
      });
      setSelectedPrimaryByGroup(defaults);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadDuplicates();
  }, [bookmarks.length]);

  const handleScanRecommendations = async () => {
    setError(null);
    setFeedback(null);
    setScanningAi(true);
    try {
      await api.generateRecommendations();
      await onRefresh();
      setFeedback('AI Discovery scan completed. Review suggestions below before applying.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate recommendations.');
    } finally {
      setScanningAi(false);
    }
  };

  const handleOrganizeScan = async () => {
    setError(null);
    setFeedback(null);
    setOrganizeWarning(null);
    setOrganizing(true);
    try {
      const result = await api.organizeLibrary();
      await onRefresh();
      const pendingCount = result.proposals.filter((item) => item.status === 'pending').length;
      setOrganizeWarning(pendingCount > 0 ? result.warning : null);
      setFeedback(
        pendingCount > 0
          ? 'Organization suggestions are ready. Approve a bookmark only if the category, tags, folder, and summary look right.'
          : 'No bookmark organization changes were needed right now.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to organize bookmarks.');
    } finally {
      setOrganizing(false);
    }
  };

  const handleOrganizationDecision = async (id: string, decision: 'approve' | 'dismiss') => {
    setError(null);
    try {
      await api.decideOrganization(id, decision);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleDecision = async (id: string, decision: 'approve' | 'dismiss') => {
    setError(null);
    try {
      await api.decideRecommendation(id, decision);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleMergeDuplicates = async (group: DuplicateGroup) => {
    const primaryId = selectedPrimaryByGroup[group.normalizedUrl] || group.bookmarks[0]?.id;
    if (!primaryId) return;
    setMergingGroup(group.normalizedUrl);
    setError(null);
    try {
      await api.mergeDuplicates(
        primaryId,
        group.bookmarks.map((b) => b.id)
      );
      await onRefresh();
      await loadDuplicates();
      setFeedback('Duplicate bookmarks merged safely while preserving tags and notes.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to merge duplicates.');
    } finally {
      setMergingGroup(null);
    }
  };

  const handleMergeFolders = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceFolderId || !targetFolderId || sourceFolderId === targetFolderId) {
      setError('Select two different folders to merge.');
      return;
    }
    setError(null);
    try {
      await api.mergeFolders(sourceFolderId, targetFolderId);
      setSourceFolderId('');
      setTargetFolderId('');
      await onRefresh();
      setFeedback('Folders consolidated cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Folder merge failed.');
    }
  };

  const bookmarkMap = new Map(bookmarks.map((b) => [b.id, b]));
  const pending = recommendations.filter((r) => r.status === 'pending');
  const pendingOrganization = organizationProposals.filter((item) => item.status === 'pending');
  const folderName = (folderId: string | null) => folderPathLabel(folders, folderId);

  return (
    <div className="space-y-8">
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Bookmark organization */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-[#1E2B4D]">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00D9FF]" />
              Organize Saved Bookmarks
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Review suggested categories, tags, folders, and summaries. Nothing changes until you approve a bookmark.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOrganizeScan}
            disabled={organizing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {organizing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {organizing ? 'Organizing Library...' : 'Review Organization Suggestions'}
          </button>
        </div>

        {(organizeWarning || !geminiConfigured) && (
          <p className="mt-4 text-xs text-amber-600 dark:text-amber-400">
            {organizeWarning ||
              'Gemini is not configured, so LinkSpace will use local organization rules. Add GEMINI_API_KEY on the server for richer AI suggestions.'}
          </p>
        )}

        {pendingOrganization.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No pending bookmark organization suggestions. Run a scan to review uncategorized, untagged, or unsummarized bookmarks.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingOrganization.map((proposal) => (
              <div
                key={proposal.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {proposal.title}
                    </h3>
                    <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      {proposal.source === 'ai' ? 'AI' : 'Local rules'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {proposal.reason}
                  </p>
                  <dl className="mt-3 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <div>
                      <span className="font-medium text-slate-700 dark:text-slate-200">Category: </span>
                      {proposal.currentCategory || 'Uncategorized'}
                      {proposal.currentSubcategory ? ` / ${proposal.currentSubcategory}` : ''}
                      {proposal.currentCategory === proposal.suggestedCategory &&
                      proposal.currentSubcategory === proposal.suggestedSubcategory
                        ? ' (unchanged)'
                        : ` → ${proposal.suggestedCategory}${proposal.suggestedSubcategory ? ` / ${proposal.suggestedSubcategory}` : ''}`}
                    </div>
                    <div>
                      <span className="font-medium text-slate-700 dark:text-slate-200">Folder: </span>
                      {folderName(proposal.currentFolderId)}
                      {' → '}
                      {proposal.suggestedFolderId
                        ? folderName(proposal.suggestedFolderId)
                        : proposal.suggestedNewFolderName
                          ? `${proposal.suggestedCategory}${
                              proposal.suggestedSubcategory
                                ? ` / ${proposal.suggestedSubcategory}`
                                : ` / ${proposal.suggestedNewFolderName}`
                            }`
                          : 'Keep current folder'}
                    </div>
                    <div>
                      <span className="font-medium text-slate-700 dark:text-slate-200">Tags: </span>
                      {proposal.suggestedTags.length > 0
                        ? proposal.suggestedTags.map((tag) => `#${tag}`).join(' ')
                        : 'None'}
                    </div>
                    {proposal.suggestedSummary && (
                      <div>
                        <span className="font-medium text-slate-700 dark:text-slate-200">Summary: </span>
                        {proposal.suggestedSummary}
                      </div>
                    )}
                  </dl>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-slate-200 dark:border-[#1E2B4D]">
                  <button
                    type="button"
                    onClick={() => handleOrganizationDecision(proposal.id, 'approve')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOrganizationDecision(proposal.id, 'dismiss')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Smart Folder Recommendations */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-[#1E2B4D]">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#925CFF]" />
              Smart Folder & Reorganization Recommendations
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              AI analyzes your saved websites to suggest folders and cleanups. Changes only apply when you approve them.
            </p>
          </div>

          <button
            type="button"
            onClick={handleScanRecommendations}
            disabled={scanningAi}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {scanningAi ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {scanningAi ? 'Scanning Library...' : 'Run AI Organization Scan'}
          </button>
        </div>

        {!geminiConfigured && (
          <p className="mt-4 text-xs text-amber-600 dark:text-amber-400">
            Gemini is not configured, so folder scans use local organization rules. Suggestions still wait for your approval.
          </p>
        )}

        {pending.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No pending AI recommendations right now.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {pending.map((rec) => (
              <div
                key={rec.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] flex flex-col justify-between gap-4"
              >
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {rec.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {rec.reason}
                  </p>
                  <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Target:
                    </span>{' '}
                    {rec.suggestedCategory}
                    {rec.suggestedSubcategory ? ` / ${rec.suggestedSubcategory}` : ''}
                    {rec.suggestedFolderName ? ` · ${rec.suggestedFolderName}` : ''}
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {rec.bookmarkIds.map((bid) => {
                      const bm = bookmarkMap.get(bid);
                      return bm ? <li key={bid} className="truncate">• {bm.title}</li> : null;
                    })}
                  </ul>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-slate-200 dark:border-[#1E2B4D]">
                  <button
                    type="button"
                    onClick={() => handleDecision(rec.id, 'approve')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(rec.id, 'dismiss')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Duplicate Detection & Merging */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <div className="pb-4 border-b border-slate-100 dark:border-[#1E2B4D]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Merge className="w-4 h-4 text-[#00D9FF]" />
            Duplicate Bookmark Detection &amp; Merging
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Compare normalized URLs, choose your primary bookmark, and merge tags, summaries, and notes without losing data.
          </p>
        </div>

        {duplicates.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No duplicate bookmarks detected in your library.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {duplicates.map((group) => (
              <div
                key={group.normalizedUrl}
                className="p-4 rounded-xl bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                    Normalized URL: {group.normalizedUrl}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleMergeDuplicates(group)}
                    disabled={mergingGroup === group.normalizedUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-50 shrink-0"
                  >
                    <Merge className="w-3.5 h-3.5" />
                    Confirm &amp; Merge ({group.bookmarks.length})
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {group.bookmarks.map((bm) => {
                    const isPrimary = selectedPrimaryByGroup[group.normalizedUrl] === bm.id;
                    return (
                      <label
                        key={bm.id}
                        className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                          isPrimary
                            ? 'border-[#1769FF] bg-[#1769FF]/8'
                            : 'border-slate-200 dark:border-[#1E2B4D]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name={`primary-${group.normalizedUrl}`}
                            checked={isPrimary}
                            onChange={() =>
                              setSelectedPrimaryByGroup((prev) => ({
                                ...prev,
                                [group.normalizedUrl]: bm.id,
                              }))
                            }
                            className="mt-1 accent-[#1769FF]"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {bm.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Added {new Date(bm.createdAt).toLocaleDateString()} · {bm.tags.length} tags
                            </p>
                            {bm.aiSummary && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                                {bm.aiSummary}
                              </p>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Consolidate Folders */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <FolderGit2 className="w-4 h-4 text-[#1769FF]" />
          Consolidate Folders
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Move all bookmarks and subfolders from a redundant folder into a target folder.
        </p>

        <form onSubmit={handleMergeFolders} className="mt-4 flex flex-col sm:flex-row gap-3">
          <select
            value={sourceFolderId}
            onChange={(e) => setSourceFolderId(e.target.value)}
            className="flex-1 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100"
          >
            <option value="">Select source folder to merge...</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {nestedFolderOptionLabel(folders, f)}
              </option>
            ))}
          </select>

          <select
            value={targetFolderId}
            onChange={(e) => setTargetFolderId(e.target.value)}
            className="flex-1 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100"
          >
            <option value="">Select destination folder...</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {nestedFolderOptionLabel(folders, f)}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-[#1769FF] text-white hover:opacity-90 whitespace-nowrap shrink-0"
          >
            Merge Folders
          </button>
        </form>
      </section>
    </div>
  );
};
