import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import type { ImportPreviewItem } from '../types/bookmark';

interface ImportExportViewProps {
  onRefresh: () => Promise<void>;
}

export const ImportExportView: React.FC<ImportExportViewProps> = ({ onRefresh }) => {
  const [previewItems, setPreviewItems] = useState<ImportPreviewItem[] | null>(null);
  const [duplicatesFound, setDuplicatesFound] = useState(0);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [loadingImport, setLoadingImport] = useState(false);

  const [restoreJson, setRestoreJson] = useState<unknown | null>(null);
  const [restoreSummary, setRestoreSummary] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [loadingRestore, setLoadingRestore] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleHtmlUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    setLoadingImport(true);
    try {
      const html = await file.text();
      const preview = await api.previewHtmlImport(html);
      setPreviewItems(preview.items);
      setDuplicatesFound(preview.duplicatesFound);
      if (preview.items.length === 0) {
        setError('No valid HTTP/HTTPS bookmarks found in that HTML export.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse bookmark file.');
    } finally {
      setLoadingImport(false);
    }
  };

  const handleCommitImport = async () => {
    if (!previewItems) return;
    setError(null);
    setLoadingImport(true);
    try {
      const result = await api.commitHtmlImport(previewItems, skipDuplicates);
      setPreviewItems(null);
      await onRefresh();
      setFeedback(`Successfully imported ${result.importedCount} bookmarks while preserving folder hierarchy.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setLoadingImport(false);
    }
  };

  const handleBackupUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { bookmarks?: unknown[]; folders?: unknown[] };
      if (!Array.isArray(parsed.bookmarks) || !Array.isArray(parsed.folders)) {
        throw new Error('Invalid LinkSpace backup file. Expected bookmarks and folders arrays.');
      }
      setRestoreJson(parsed);
      setRestoreSummary(
        `Backup validated: ${parsed.bookmarks.length} bookmarks and ${parsed.folders.length} folders.`
      );
    } catch (err) {
      setRestoreJson(null);
      setRestoreSummary(null);
      setError(err instanceof Error ? err.message : 'Invalid JSON backup file.');
    }
  };

  const handleCommitRestore = async () => {
    if (!restoreJson) return;
    setError(null);
    setLoadingRestore(true);
    try {
      await api.restoreBackup(restoreJson, restoreMode);
      setRestoreJson(null);
      setRestoreSummary(null);
      await onRefresh();
      setFeedback(
        restoreMode === 'merge'
          ? 'Backup merged safely with your existing bookmarks.'
          : 'Library restored from backup.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setLoadingRestore(false);
    }
  };

  return (
    <div className="space-y-8">
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Browser HTML Import */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Upload className="w-4 h-4 text-[#1769FF]" />
          Import Browser Bookmarks (Chrome, Firefox, Netscape HTML)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Upload a standard HTML bookmark export. LinkSpace AI parses nested folders, highlights duplicates, and lets you preview before importing.
        </p>

        <div className="mt-4">
          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] cursor-pointer">
            {loadingImport ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            Choose HTML Bookmark File
            <input
              type="file"
              accept=".html,.htm,text/html"
              onChange={handleHtmlUpload}
              className="sr-only"
            />
          </label>
        </div>

        {previewItems && previewItems.length > 0 && (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D]">
              <div className="text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                Found <strong>{previewItems.length}</strong> bookmarks ({duplicatesFound} already in library)
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="accent-[#1769FF]"
                />
                Skip existing duplicates
              </label>
            </div>

            <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-[#1E2B4D] rounded-lg divide-y divide-slate-100 dark:divide-[#1E2B4D]">
              {previewItems.slice(0, 100).map((item) => (
                <div
                  key={item.tempId}
                  className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {item.folderPath.length > 0 ? item.folderPath.join(' / ') : 'Root'} · {item.url}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-medium ${
                      item.isDuplicate
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {item.isDuplicate ? 'Duplicate' : 'New'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPreviewItems(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel Import
              </button>
              <button
                type="button"
                onClick={handleCommitImport}
                disabled={loadingImport}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-50"
              >
                Import Approved Bookmarks
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Export Library */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Download className="w-4 h-4 text-[#00D9FF]" />
          Export &amp; Full Library Backup
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Export portable browser-compatible HTML, spreadsheet-ready CSV, or a complete JSON backup including folders, summaries, tags, and notes.
        </p>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href="/api/export/html"
            download="linkspace-bookmarks.html"
            className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] transition-colors"
          >
            <FileCode2 className="w-5 h-5 text-[#1769FF] shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">HTML Export</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Chrome / Firefox format</p>
            </div>
          </a>

          <a
            href="/api/export/csv"
            download="linkspace-bookmarks.csv"
            className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] transition-colors"
          >
            <FileSpreadsheet className="w-5 h-5 text-emerald-500 shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">CSV Export</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Spreadsheet compatible</p>
            </div>
          </a>

          <a
            href="/api/export/json"
            download="linkspace-backup.json"
            className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] transition-colors"
          >
            <FileJson className="w-5 h-5 text-[#925CFF] shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Full JSON Backup</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Folders, tags &amp; summaries</p>
            </div>
          </a>
        </div>
      </section>

      {/* Restore Backup */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-[#925CFF]" />
          Restore from JSON Backup
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Backups are validated before restoring. Choose whether to merge non-duplicates into your library or replace existing data.
        </p>

        <div className="mt-4">
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] text-slate-800 dark:text-slate-100 cursor-pointer">
            Select JSON Backup File
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleBackupUpload}
              className="sr-only"
            />
          </label>
        </div>

        {restoreSummary && (
          <div className="mt-4 p-4 rounded-lg bg-slate-50 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] space-y-3">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {restoreSummary}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="restoreMode"
                  checked={restoreMode === 'merge'}
                  onChange={() => setRestoreMode('merge')}
                  className="accent-[#1769FF]"
                />
                Safe Merge (add missing bookmarks &amp; folders)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="restoreMode"
                  checked={restoreMode === 'replace'}
                  onChange={() => setRestoreMode('replace')}
                  className="accent-[#1769FF]"
                />
                Replace Existing Library
              </label>
            </div>
            <button
              type="button"
              onClick={handleCommitRestore}
              disabled={loadingRestore}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-50"
            >
              {loadingRestore ? 'Restoring...' : 'Confirm Restore'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
