import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ExternalLink,
  Loader2,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { Bookmark, FolderNode } from '../types/bookmark';
import { nestedFolderOptionLabel } from '../lib/folderPath';

interface BookmarkDetailDrawerProps {
  bookmark: Bookmark;
  folders: FolderNode[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export const BookmarkDetailDrawer: React.FC<BookmarkDetailDrawerProps> = ({
  bookmark,
  folders,
  onClose,
  onUpdated,
}) => {
  const [title, setTitle] = useState(bookmark.title);
  const [url, setUrl] = useState(bookmark.url);
  const [category, setCategory] = useState(bookmark.category);
  const [subcategory, setSubcategory] = useState(bookmark.subcategory);
  const [folderId, setFolderId] = useState(bookmark.folderId || '');
  const [tagsInput, setTagsInput] = useState(bookmark.tags.join(', '));
  const [aiSummary, setAiSummary] = useState(bookmark.aiSummary);
  const [description, setDescription] = useState(bookmark.description);
  const [notes, setNotes] = useState(bookmark.notes);
  const [isFavorite, setIsFavorite] = useState(bookmark.isFavorite);

  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [checkingLink, setCheckingLink] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await api.updateBookmark(bookmark.id, {
        title: title.trim() || bookmark.title,
        url: url.trim(),
        category: category.trim() || 'Uncategorized',
        subcategory: subcategory.trim(),
        folderId: folderId || null,
        tags: tagsInput
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        aiSummary: aiSummary.trim(),
        description: description.trim(),
        notes: notes.trim(),
        isFavorite,
      });
      await onUpdated();
      setFeedback('Bookmark changes saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update bookmark.');
    } finally {
      setSaving(false);
    }
  };

  const handleSuggestOrganization = async () => {
    setError(null);
    setWarning(null);
    setFeedback(null);
    setOrganizing(true);
    try {
      const preview = await api.previewBookmark(url.trim() || bookmark.url, true);
      if (preview.aiSuggestion) {
        if (!category.trim() || category === 'Uncategorized') {
          setCategory(preview.aiSuggestion.category || category);
        }
        if (!subcategory.trim()) {
          setSubcategory(preview.aiSuggestion.subcategory || subcategory);
        }
        const mergedTags = Array.from(
          new Set(
            [...tagsInput.split(','), ...preview.aiSuggestion.tags]
              .map((tag) => tag.trim().toLowerCase())
              .filter(Boolean)
          )
        );
        setTagsInput(mergedTags.join(', '));
        if (!aiSummary.trim() && preview.aiSuggestion.aiSummary) {
          setAiSummary(preview.aiSuggestion.aiSummary);
        }
        if (!folderId && preview.aiSuggestion.suggestedFolderId) {
          setFolderId(preview.aiSuggestion.suggestedFolderId);
        }
        setFeedback(
          preview.aiSuggestion.source === 'fallback'
            ? 'Local organization suggestions are filled in. Existing details were kept. Review them, then save if they look right.'
            : 'AI organization suggestions are filled in. Existing details were kept. Review them, then save if they look right.'
        );
      }
      if (preview.aiWarning) setWarning(preview.aiWarning);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not suggest organization.');
    } finally {
      setOrganizing(false);
    }
  };

  const handleRegenerateSummary = async () => {
    setError(null);
    setFeedback(null);
    setSummarizing(true);
    try {
      const updated = await api.regenerateSummary(bookmark.id);
      setAiSummary(updated.aiSummary);
      await onUpdated();
      setFeedback('AI summary regenerated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not regenerate summary.');
    } finally {
      setSummarizing(false);
    }
  };

  const handleCheckLink = async () => {
    setError(null);
    setFeedback(null);
    setCheckingLink(true);
    try {
      await api.checkLinks([bookmark.id]);
      await onUpdated();
      setFeedback('Website link status updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Link check failed.');
    } finally {
      setCheckingLink(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await api.deleteBookmark(bookmark.id);
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete bookmark.');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Bookmark details"
    >
      <div className="w-full max-w-xl h-full overflow-y-auto bg-white dark:bg-[#101933] border-l border-slate-200 dark:border-[#1E2B4D] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#1E2B4D] sticky top-0 bg-white dark:bg-[#101933] z-10">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              Bookmark Details
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsFavorite((prev) => !prev)}
              className="p-2 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Toggle favorite"
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
            </button>
            <a
              href={bookmark.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1769FF]/10 text-[#1769FF] dark:text-[#00D9FF] hover:bg-[#1769FF]/20"
            >
              Visit
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4 flex-1">
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {warning && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{warning}</span>
            </div>
          )}

          {feedback && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
              {feedback}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pb-3 border-b border-slate-100 dark:border-[#1E2B4D]">
            <div className="flex items-center gap-2 tabular-nums">
              <span>Added {new Date(bookmark.createdAt).toLocaleDateString()}</span>
              <span aria-hidden="true">·</span>
              <span>Visits: {bookmark.visitCount}</span>
              <span aria-hidden="true">·</span>
              <span>Status: {bookmark.status}</span>
            </div>
            <button
              type="button"
              onClick={handleCheckLink}
              disabled={checkingLink}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1769FF] dark:text-[#00D9FF] hover:underline disabled:opacity-50"
            >
              {checkingLink ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Activity className="w-3.5 h-3.5" />
              )}
              Check Link Now
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Original URL
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subcategory
              </label>
              <input
                type="text"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Folder
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              >
                <option value="">Uncategorized</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {nestedFolderOptionLabel(folders, f)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                AI Website Summary
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleSuggestOrganization}
                  disabled={organizing}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1769FF] dark:text-[#00D9FF] hover:underline disabled:opacity-50"
                >
                  {organizing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Suggest Organization
                </button>
                <button
                  type="button"
                  onClick={handleRegenerateSummary}
                  disabled={summarizing}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1769FF] dark:text-[#00D9FF] hover:underline disabled:opacity-50"
                >
                  {summarizing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Regenerate Summary
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={aiSummary}
              onChange={(e) => setAiSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Website Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Personal Notes
            </label>
            <textarea
              rows={3}
              placeholder="Add personal reminders, reading notes, or context..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-[#1E2B4D] flex flex-wrap items-center justify-between gap-3">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Bookmark
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-600 dark:text-rose-400">Confirm delete?</span>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
