import React, { useState } from 'react';
import { Loader2, Lock, Mail, User } from 'lucide-react';
import { api, type AuthUser } from '../api/client';
import { LinkSpaceLogo } from './LinkSpaceLogo';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser, notice?: string | null) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const result = await api.signUp({ name, email, password });
        const notice = result.claimedLegacyLibrary
          ? `Your previous shared library was moved into this account (${result.claimedBookmarkCount} bookmark${
              result.claimedBookmarkCount === 1 ? '' : 's'
            }).`
          : null;
        onAuthenticated(result.user, notice);
      } else {
        const result = await api.signIn({ email, password });
        onAuthenticated(result.user, null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to continue.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090F20] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
          <LinkSpaceLogo />
        </div>

        <section className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#101933] border border-slate-200 dark:border-[#1E2B4D] shadow-[0_0_40px_rgba(23,105,255,0.08)]">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#1769FF] dark:text-[#00D9FF] font-medium">
            Your Digital World, Intelligently Organized
          </p>
          <h1 className="font-display text-2xl font-semibold mt-2">
            {mode === 'signin' ? 'Sign in to your library' : 'Create your library'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
            Each account keeps its own bookmarks, folders, and settings. Sign in to open your private
            LinkSpace library.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Name</span>
                <span className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B4D] bg-slate-50 dark:bg-[#090F20] px-3 py-2.5">
                  <User className="w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="flex-1 bg-transparent text-sm focus:outline-none"
                    placeholder="Your name"
                    required
                  />
                </span>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Email</span>
              <span className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B4D] bg-slate-50 dark:bg-[#090F20] px-3 py-2.5">
                <Mail className="w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-1 bg-transparent text-sm focus:outline-none"
                  placeholder="you@example.com"
                  required
                />
              </span>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Password</span>
              <span className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B4D] bg-slate-50 dark:bg-[#090F20] px-3 py-2.5">
                <Lock className="w-4 h-4 text-slate-400" />
                <input
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="flex-1 bg-transparent text-sm focus:outline-none"
                  placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                  required
                  minLength={mode === 'signup' ? 8 : 1}
                />
              </span>
            </label>

            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1769FF] text-white hover:bg-[#1458d6] disabled:opacity-70"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <p className="text-xs text-slate-500 dark:text-slate-400 mt-5 text-center">
            {mode === 'signin' ? 'Need an account?' : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin');
                setError(null);
              }}
              className="text-[#1769FF] dark:text-[#00D9FF] font-medium hover:underline"
            >
              {mode === 'signin' ? 'Create one' : 'Sign in'}
            </button>
          </p>
        </section>
      </div>
    </div>
  );
};
