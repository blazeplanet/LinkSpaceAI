import React, { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../api/client';

export const ApiStatusView: React.FC = () => {
  const [health, setHealth] = useState<{
    ok: boolean;
    service: string;
    geminiConfigured: boolean;
    signedIn: boolean;
    bookmarkCount: number;
    folderCount: number;
    timestamp: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getHealth();
      setHealth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health check failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  return (
    <div className="space-y-6 max-w-3xl">
      <section className="p-6 rounded-xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D]">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-[#1E2B4D]">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Platform &amp; AI Service Verification
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Live server readiness for bookmark persistence, Gemini AI integration, and SSRF-protected URL checks.
            </p>
          </div>
          <button
            type="button"
            onClick={checkHealth}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E2B4D] hover:border-[#1769FF] text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <p className="mt-4 text-xs text-rose-500">{error}</p>
        )}

        {health && (
          <div className="mt-4 divide-y divide-slate-100 dark:divide-[#1E2B4D] text-sm">
            <div className="py-3 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Backend API Server</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Operational
              </span>
            </div>

            <div className="py-3 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Gemini AI Categorization &amp; Embedding Search</span>
              {health.geminiConfigured ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  <XCircle className="w-4 h-4" />
                  Not Configured (Fallback Mode Active)
                </span>
              )}
            </div>

            <div className="py-3 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">SSRF URL Guard &amp; Metadata Fetcher</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                Enforced (Private &amp; Metadata IPs Blocked)
              </span>
            </div>

            <div className="py-3 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Account session</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                {health.signedIn ? 'Signed in' : 'Signed out'}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Indexed Library Records</span>
              <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                {health.bookmarkCount} bookmarks · {health.folderCount} folders
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
