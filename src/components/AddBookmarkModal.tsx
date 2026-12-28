import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Sparkles, X } from 'lucide-react';
import { api } from '../api/client';
import type { FolderNode } from '../types/bookmark';
import { nestedFolderOptionLabel } from '../lib/folderPath';

interface AddBookmarkModalProps {
  folders: FolderNode[];
  autoAnalyze: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export const AddBookmarkModal: React.FC<AddBookmarkModalProps> = ({
  folders,
  autoAnalyze,
  onClose,
  onSaved,
}) => {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [folderId, setFolderId] = useState<string>('');
  const [newFolderName, setNewFolderName] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [favicon, setFavicon] = useState('');
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<string | null>(null);
  const [suggestionSource, setSuggestionSource] = useState<'ai' | 'fallback' | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleAnalyze = async () => {
    setError(null);
    setWarning(null);
    setDuplicateInfo(null);
    setSuggestionSource(null);

    const trimmed = url.trim();
    if (!trimmed) {
      setError('Enter a website URL to analyze.');
      return;
    }

    const withProtocol =
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`;
    setUrl(withProtocol);

    setAnalyzing(true);
    try {
      const preview = await api.previewBookmark(withProtocol, autoAnalyze);
      setTitle(preview.title || '');
      setDescription(preview.description || '');
      setFavicon(preview.favicon || '');
      setHttpStatus(preview.httpStatus);

      if (preview.existingDuplicateTitle) {
        setDuplicateInfo(
          `A bookmark with this normalized URL already exists: "${preview.existingDuplicateTitle}". You can still save or merge duplicates later.`
        );
      }

      if (preview.aiSuggestion) {
        setSuggestionSource(preview.aiSuggestion.source || 'ai');
        setCategory(preview.aiSuggestion.category || '');
        setSubcategory(preview.aiSuggestion.subcategory || '');
        setAiSummary(preview.aiSuggestion.aiSummary || '');
        setTagsInput(preview.aiSuggestion.tags.join(', '));
        if (preview.aiSuggestion.suggestedFolderId) {
          setFolderId(preview.aiSuggestion.suggestedFolderId);
          setNewFolderName('');
        } else if (preview.aiSuggestion.suggestedNewFolderName) {
          setFolderId('');
          setNewFolderName(preview.aiSuggestion.suggestedNewFolderName);
        }
      }

      const warnings = [preview.metadataWarning, preview.aiWarning].filter(Boolean);
      if (warnings.length > 0) {
        setWarning(warnings.join(' '));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze URL.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = url.trim();
    if (!trimmed) {
      setError('URL is required.');
      return;
    }
    const finalUrl =
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`;

    setSaving(true);
    try {
      await api.createBookmark({
        url: finalUrl,
        title: title.trim() || undefined,
        description: description.trim(),
        aiSummary: aiSummary.trim(),
        category: category.trim() || 'Uncategorized',
        subcategory: subcategory.trim(),
        folderId: folderId || null,
        newFolderName: newFolderName.trim() || undefined,
        tags: tagsInput
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        favicon: favicon || undefined,
        status: httpStatus ? (httpStatus >= 200 && httpStatus < 300 ? 'ok' : 'error') : 'unchecked',
        httpStatus,
        isFavorite,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bookmark.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-bookmark-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#1E2B4D]">
          <div>
            <h2
              id="add-bookmark-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Add Bookmark
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Fetch metadata safely, generate an AI summary, and review organization before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Website URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                placeholder="https://example.com/article"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              />
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-slate-900 dark:bg-[#1769FF]/15 text-white dark:text-[#00D9FF] border border-transparent dark:border-[#1769FF]/40 hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {analyzing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {analyzing ? 'Analyzing...' : 'Fetch & Analyze'}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {warning && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{warning}</span>
            </div>
          )}

          {suggestionSource && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {suggestionSource === 'ai'
                ? 'AI suggested the category, tags, folder, and summary below. Edit anything before saving.'
                : 'Local organization rules suggested the details below because AI was unavailable. Edit anything before saving.'}
            </p>
          )}

          {duplicateInfo && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#925CFF]/10 border border-[#925CFF]/30 text-xs text-slate-700 dark:text-slate-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#925CFF]" />
              <span>{duplicateInfo}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Title
              </label>
              <input
                type="text"
                placeholder="Website title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Assign to Folder
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              >
                <option value="">Uncategorized (No folder)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {nestedFolderOptionLabel(folders, f)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!folderId && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Or Create Suggested New Folder (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. AI Research Tools"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              />
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                New folders are nested under the main category, then the subcategory, so related bookmarks stay grouped.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Main Category
              </label>
              <input
                type="text"
                placeholder="e.g. Artificial Intelligence"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Subcategory
              </label>
              <input
                type="text"
                placeholder="e.g. AI Coding Assistants"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Tags (comma separated)
            </label>
            <input
              type="text"
              placeholder="typescript, security, docs"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              AI Summary
            </label>
            <textarea
              rows={3}
              placeholder="Concise summary of what this website does and why it is useful..."
              value={aiSummary}
              onChange={(e) => setAiSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1769FF]"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
              className="w-4 h-4 rounded accent-[#1769FF]"
            />
            Add to Favorites immediately
          </label>

          <div className="pt-3 border-t border-slate-200 dark:border-[#1E2B4D] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-50"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Bookmark
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
