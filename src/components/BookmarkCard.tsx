import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import type { Bookmark, FolderNode } from '../types/bookmark';

interface BookmarkCardProps {
  bookmark: Bookmark;
  folderName: string | null;
  viewMode: 'grid' | 'list';
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onToggleFavorite: (bookmark: Bookmark) => void;
  onOpenDetail: (bookmark: Bookmark) => void;
  onOpenExternal: (bookmark: Bookmark) => void;
  onSelectTag: (tag: string) => void;
}

function formatStatusLabel(bookmark: Bookmark): { text: string; tone: string } {
  switch (bookmark.status) {
    case 'ok':
      return {
        text: bookmark.httpStatus ? `Reachable · ${bookmark.httpStatus}` : 'Reachable',
        tone: 'text-emerald-600 dark:text-emerald-400',
      };
    case 'redirect':
      return {
        text: bookmark.httpStatus ? `Redirect · ${bookmark.httpStatus}` : 'Redirect',
        tone: 'text-amber-600 dark:text-amber-400',
      };
    case 'error':
      return {
        text: bookmark.httpStatus ? `HTTP Error · ${bookmark.httpStatus}` : 'HTTP Error',
        tone: 'text-rose-600 dark:text-rose-400',
      };
    case 'unreachable':
      return {
        text: 'Unreachable',
        tone: 'text-rose-600 dark:text-rose-400',
      };
    default:
      return {
        text: 'Not checked',
        tone: 'text-slate-400 dark:text-slate-500',
      };
  }
}

export const BookmarkCard: React.FC<BookmarkCardProps> = ({
  bookmark,
  folderName,
  viewMode,
  selected,
  onToggleSelect,
  onToggleFavorite,
  onOpenDetail,
  onOpenExternal,
  onSelectTag,
}) => {
  const [imgError, setImgError] = useState(false);
  const [copied, setCopied] = useState(false);

  const statusInfo = formatStatusLabel(bookmark);
  let hostname = bookmark.url;
  try {
    hostname = new URL(bookmark.url).hostname.replace(/^www\./, '');
  } catch {
    hostname = bookmark.url;
  }

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(bookmark.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard blocked
    }
  };

  if (viewMode === 'list') {
    return (
      <div
        draggable
        onDragStart={(e) => e.dataTransfer.setData('text/bookmark-id', bookmark.id)}
        onClick={() => onOpenDetail(bookmark)}
        className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
          selected
            ? 'bg-[#1769FF]/8 border-[#1769FF]'
            : 'bg-white dark:bg-[#101933] border-slate-200 dark:border-[#1E2B4D] hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <input
            type="checkbox"
            checked={selected}
            onClick={(e) => e.stopPropagation()}
            onChange={() => onToggleSelect(bookmark.id)}
            aria-label={`Select ${bookmark.title}`}
            className="mt-1 sm:mt-0 w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#1769FF] shrink-0"
          />

          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] flex items-center justify-center shrink-0 overflow-hidden">
            {!imgError && bookmark.favicon ? (
              <img
                src={bookmark.favicon}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-4 h-4 object-contain"
              />
            ) : (
              <Globe className="w-4 h-4 text-slate-400" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {bookmark.title}
              </h3>
              <span className="text-xs font-mono text-slate-400 dark:text-slate-500 truncate hidden md:inline">
                {hostname}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <span>{bookmark.category || 'Uncategorized'}</span>
              {bookmark.subcategory && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>{bookmark.subcategory}</span>
                </>
              )}
              {folderName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{folderName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1 ${statusInfo.tone}`}>
                {bookmark.status === 'error' || bookmark.status === 'unreachable' ? (
                  <AlertTriangle className="w-3 h-3" />
                ) : bookmark.status === 'ok' ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : null}
                {statusInfo.text}
              </span>
            </div>
          </div>
        </div>

        <div
          className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onToggleFavorite(bookmark)}
            title={bookmark.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className="p-2 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Star
              className={`w-4 h-4 ${bookmark.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`}
            />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            title="Copy URL"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onOpenDetail(bookmark)}
            title="Edit details"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <a
            href={bookmark.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onOpenExternal(bookmark)}
            title="Open website"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-[#1769FF] dark:text-[#00D9FF] hover:bg-[#1769FF]/10 transition-colors whitespace-nowrap shrink-0"
          >
            Visit
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <article
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/bookmark-id', bookmark.id)}
      onClick={() => onOpenDetail(bookmark)}
      className={`group flex flex-col justify-between p-5 rounded-xl border transition-colors cursor-pointer ${
        selected
          ? 'bg-[#1769FF]/8 border-[#1769FF]'
          : 'bg-white dark:bg-[#101933] border-slate-200 dark:border-[#1E2B4D] hover:border-slate-300 dark:hover:border-slate-600'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <input
              type="checkbox"
              checked={selected}
              onClick={(e) => e.stopPropagation()}
              onChange={() => onToggleSelect(bookmark.id)}
              aria-label={`Select ${bookmark.title}`}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#1769FF] shrink-0"
            />
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D] flex items-center justify-center shrink-0 overflow-hidden">
              {!imgError && bookmark.favicon ? (
                <img
                  src={bookmark.favicon}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-4 h-4 object-contain"
                />
              ) : (
                <Globe className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-mono text-slate-400 dark:text-slate-500 truncate">
                {hostname}
              </p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {bookmark.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(bookmark);
            }}
            aria-label={bookmark.isFavorite ? 'Remove favorite' : 'Favorite bookmark'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
          >
            <Star
              className={`w-4 h-4 ${bookmark.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`}
            />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
          {bookmark.aiSummary || bookmark.description || 'No summary saved yet. Open details to generate or write one.'}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {bookmark.category || 'Uncategorized'}
          </span>
          {bookmark.subcategory && (
            <>
              <span aria-hidden="true">/</span>
              <span>{bookmark.subcategory}</span>
            </>
          )}
          {folderName && (
            <>
              <span aria-hidden="true">·</span>
              <span>Folder: {folderName}</span>
            </>
          )}
        </div>

        {bookmark.tags.length > 0 && (
          <div
            className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400"
            onClick={(e) => e.stopPropagation()}
          >
            {bookmark.tags.slice(0, 5).map((tag, idx) => (
              <React.Fragment key={tag}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <button
                  type="button"
                  onClick={() => onSelectTag(tag)}
                  className="hover:text-[#1769FF] dark:hover:text-[#00D9FF] transition-colors"
                >
                  #{tag}
                </button>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      <div
        className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E2B4D] flex items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <span className={`inline-flex items-center gap-1.5 text-xs ${statusInfo.tone}`}>
          {bookmark.status === 'error' || bookmark.status === 'unreachable' ? (
            <AlertTriangle className="w-3.5 h-3.5" />
          ) : bookmark.status === 'ok' ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : null}
          {statusInfo.text}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            title="Copy URL"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onOpenDetail(bookmark)}
            title="Edit bookmark"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <a
            href={bookmark.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onOpenExternal(bookmark)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg text-[#1769FF] dark:text-[#00D9FF] hover:bg-[#1769FF]/10 transition-colors whitespace-nowrap shrink-0"
          >
            Open
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </article>
  );
};

export type { FolderNode };
