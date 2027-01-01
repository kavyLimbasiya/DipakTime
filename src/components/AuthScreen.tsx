import React, { useState } from 'react';
import { ArrowRight, Lock, Mail, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import {
  loginLocal,
  openDipakLocalWorkspace,
  resetPasswordLocal,
  signUpLocal,
} from '../lib/storage';
import { UserAccount } from '../types';
import { ClockEmblem } from './ClockEmblem';

interface AuthScreenProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAuthenticated: (user: UserAccount) => void;
}

type AuthMode = 'login' | 'signup' | 'reset';

export function AuthScreen({ theme, onToggleTheme, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [useDipakPreset, setUseDipakPreset] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (mode === 'signup') {
        const user = await signUpLocal(fullName, email, password, useDipakPreset);
        onAuthenticated(user);
      } else if (mode === 'login') {
        const user = await loginLocal(email, password);
        onAuthenticated(user);
      } else {
        await resetPasswordLocal(email, password);
        setNotice('Password updated. You can now sign in with your new password.');
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickOpen() {
    setError('');
    setLoading(true);
    try {
      const user = await openDipakLocalWorkspace();
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open workspace.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="grid min-h-screen lg:grid-cols-12">
        {/* Left brand panel */}
        <aside className="flex flex-col justify-between bg-slate-900 p-8 text-white lg:col-span-5 lg:p-12">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 font-display text-sm font-bold text-white">
                IP
              </div>
              <span className="font-display text-xl font-bold tracking-tight">InvoicePro</span>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="rounded-lg border border-slate-700 p-2 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <div className="my-12 max-w-md space-y-6">
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white [text-wrap:balance] sm:text-4xl">
              GST invoicing and cash memos, built for real billing.
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Create decimal-accurate Indian GST tax invoices and Gujarati cash memos, track partial
              payments, manage customer balances, and export clean A4 PDFs and CSV reports.
            </p>

            {/* Preview card referencing the attached Dipak Time bill book */}
            <div className="flex items-center gap-4 rounded-xl border border-slate-700/80 bg-slate-800/70 p-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#f3faf4] p-1">
                <ClockEmblem className="h-12 w-12" stroke="#166534" />
              </div>
              <div className="min-w-0">
                <div className="font-gujarati text-base font-bold text-emerald-300">
                  દિપક ટાઈમ · કેશ મેમો
                </div>
                <div className="text-xs text-slate-300">
                  Includes your custom Rajkot Cash Memo A4 template alongside standard GST Tax Invoices.
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Local browser storage is active. Accounts use salted PBKDF2-SHA256 hashing with
              isolated workspaces per user.
            </span>
          </div>
        </aside>

        {/* Right auth form */}
        <main className="flex items-center justify-center p-6 sm:p-10 lg:col-span-7">
          <div className="w-full max-w-md animate-fade-in">
            <div className="mb-7">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {mode === 'login'
                  ? 'Sign in to InvoicePro'
                  : mode === 'signup'
                    ? 'Create your business account'
                    : 'Reset account password'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {mode === 'login'
                  ? 'Enter your credentials to access your saved invoices and customers.'
                  : mode === 'signup'
                    ? 'Start with an isolated workspace for your business records.'
                    : 'Update the password for an existing local workspace account.'}
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </div>
            )}
            {notice && (
              <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Full Name / Owner Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rajesh Patel"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@business.com"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {mode === 'reset' ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {mode === 'signup' && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={useDipakPreset}
                    onChange={(e) => setUseDipakPreset(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-700"
                  />
                  <span>
                    Pre-fill business profile with <strong className="font-semibold">Dipak Time (Rajkot)</strong> details and the Gujarati Cash Memo template.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-60"
              >
                <span>
                  {loading
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : mode === 'signup'
                        ? 'Create Account'
                        : 'Update Password'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>or</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <button
              type="button"
              onClick={handleQuickOpen}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              Open Dipak Time Workspace
            </button>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              {mode === 'login' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError('');
                      setNotice('');
                    }}
                    className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    Create a new account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError('');
                      setNotice('');
                    }}
                    className="hover:text-slate-900 hover:underline dark:hover:text-slate-200"
                  >
                    Forgot password?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setNotice('');
                  }}
                  className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  Back to sign in
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
