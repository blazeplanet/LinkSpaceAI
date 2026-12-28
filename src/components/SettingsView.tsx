import React, { useState } from 'react';
import { Check, LogOut, Moon, Sun } from 'lucide-react';
import { api, type AuthUser } from '../api/client';
import type { UserSettings } from '../types/bookmark';

interface SettingsViewProps {
  settings: UserSettings;
  user: AuthUser;
  onSignOut: () => Promise<void> | void;
  onUpdateSettings: (next: UserSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  user,
  onSignOut,
  onUpdateSettings,
}) => {
  const [saved, setSaved] = useState(false);

  const patch = async (partial: Partial<UserSettings>) => {
    const updated = await api.updateSettings(partial);
    onUpdateSettings(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Account
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            This library belongs only to your signed-in account.
          </p>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{user.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] text-slate-700 dark:text-slate-200"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </section>

      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#1E2B4D] pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Workspace Preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Customize appearance, default bookmark layout, and AI automation behavior.
            </p>
          </div>
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Theme</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between Midnight Navy dark mode and clean light mode.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D]">
            <button
              type="button"
              onClick={() => patch({ theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                settings.theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => patch({ theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                settings.theme === 'dark'
                  ? 'bg-[#1769FF] text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Default Bookmark Layout
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose card grid or compact list display when browsing collections.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#090F20] border border-slate-200 dark:border-[#1E2B4D]">
            <button
              type="button"
              onClick={() => patch({ defaultView: 'grid' })}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                settings.defaultView === 'grid'
                  ? 'bg-white dark:bg-[#1769FF] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => patch({ defaultView: 'list' })}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                settings.defaultView === 'list'
                  ? 'bg-white dark:bg-[#1769FF] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              List
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Automatic AI Categorization &amp; Summary on Add
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Suggest categories, tags, folders, and summaries when fetching a new URL. If Gemini is unavailable, LinkSpace uses local rules and still lets you edit before saving.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.autoAnalyzeOnAdd}
            onChange={(e) => patch({ autoAnalyzeOnAdd: e.target.checked })}
            className="w-4 h-4 accent-[#1769FF]"
          />
        </label>
      </section>
    </div>
  );
};
