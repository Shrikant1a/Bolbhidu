'use client';

import React, { useState } from 'react';
import {
  Clapperboard,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

type AuthMode = 'login' | 'register' | 'forgot' | 'recovery';

export function AuthScreen() {
  const {
    signIn,
    signUp,
    resetPassword,
    updatePassword,
    isPasswordRecovery,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(
    isPasswordRecovery ? 'recovery' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const activeMode = isPasswordRecovery ? 'recovery' : mode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      if (activeMode === 'login') {
        await signIn(email, password);
      } else if (activeMode === 'register') {
        const res = await signUp(email, password, fullName);
        if (res.needsEmailConfirmation) {
          setInfoMessage(
            'Account created! Check your email inbox to confirm your address before signing in.'
          );
          setMode('login');
        }
      } else if (activeMode === 'forgot') {
        await resetPassword(email);
        setInfoMessage(
          'Password reset link sent! Check your email to set a new password.'
        );
      } else if (activeMode === 'recovery') {
        await updatePassword(newPassword);
        setInfoMessage('Password updated successfully.');
        setMode('login');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Authentication request failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 shadow-lg shadow-violet-500/25">
            <Clapperboard className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Viral Reel Studio
          </h1>
          <p className="text-xs text-zinc-400">
            Private AI Video Studio · Protected by Supabase Auth &amp; RLS
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-2xl backdrop-blur-xl space-y-5">
          {activeMode !== 'recovery' && (
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1 text-xs">
              {(
                [
                  { id: 'login', label: 'Sign In' },
                  { id: 'register', label: 'Register' },
                  { id: 'forgot', label: 'Reset' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className={`rounded-lg py-1.5 font-medium transition cursor-pointer ${
                    activeMode === tab.id
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              {infoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {activeMode === 'register' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">
                  Full Name
                </span>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </label>
            )}

            {activeMode !== 'recovery' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">
                  Email Address
                </span>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="creator@studio.com"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </label>
            )}

            {(activeMode === 'login' || activeMode === 'register') && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">
                  Password
                </span>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </label>
            )}

            {activeMode === 'recovery' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">
                  New Password
                </span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {activeMode === 'login'
                ? 'Sign In to Studio'
                : activeMode === 'register'
                ? 'Create Private Account'
                : activeMode === 'forgot'
                ? 'Send Reset Link'
                : 'Update Password'}
            </button>
          </form>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Your projects, media, and exports are strictly private</span>
          </div>
        </div>
      </div>
    </div>
  );
}
