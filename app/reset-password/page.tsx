'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { isSupabaseConfigured, supabase } from '../../lib/supabaseClient';

type LinkStatus = 'verifying' | 'ready' | 'invalid';

const ResetPasswordPage: React.FC = () => {
  const passwordId = useId();
  const confirmId = useId();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [status, setStatus] = useState<LinkStatus>(isSupabaseConfigured ? 'verifying' : 'invalid');
  const [linkError, setLinkError] = useState<string | null>(
    isSupabaseConfigured ? null : 'Supabase is not configured.'
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let active = true;
    let settled = false;

    const markReady = () => {
      if (!active) return;
      settled = true;
      setStatus('ready');
      setLinkError(null);
    };

    const markInvalid = (reason: string) => {
      if (!active || settled) return;
      settled = true;
      setStatus('invalid');
      setLinkError(reason);
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        markReady();
      }
    });

    const verify = async () => {
      // Check for error parameters returned by Supabase in either query string or hash
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const urlError =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');

      if (urlError) {
        markInvalid(urlError);
        return;
      }

      // Support PKCE code exchange when Supabase redirects with ?code=...
      const code = searchParams.get('code');
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          markInvalid(exchangeError.message);
          return;
        }
        markReady();
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (data.session) {
        markReady();
      }
    };

    verify();

    // Prevent getting stuck forever if the user opened /reset-password directly or with a stale link
    const timeout = setTimeout(() => {
      markInvalid('This password reset link is invalid or has expired. Please request a new one.');
    }, 5000);

    return () => {
      active = false;
      clearTimeout(timeout);
      subscription.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (password !== confirmPassword) {
      setMessage({ type: 'error', text: 'Passwords do not match.' });
      return;
    }

    if (password.length < 6) {
      setMessage({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setMessage({ type: 'error', text: error.message });
      } else {
        setMessage({ type: 'success', text: 'Password updated successfully!' });
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update password.',
      });
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-sm focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-300 focus:outline-none';

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-2 text-center">
          Reset Password
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm text-center mb-6">
          Enter your new password below.
        </p>

        {status === 'verifying' && (
          <p className="text-zinc-500 dark:text-zinc-400 text-center text-sm py-4">
            Verifying your reset link…
          </p>
        )}

        {status === 'invalid' && (
          <div className="text-center space-y-4">
            <p
              role="alert"
              className="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-4 py-3 text-sm font-medium"
            >
              {linkError ?? 'This password reset link is invalid or has expired.'}
            </p>
            <Link
              href="/sign-in"
              className="inline-block px-4 py-2 text-sm font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-lg transition-colors"
            >
              Request a New Reset Link
            </Link>
          </div>
        )}

        {status === 'ready' && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label
                htmlFor={passwordId}
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
              >
                New password
              </label>
              <input
                id={passwordId}
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor={confirmId}
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
              >
                Confirm new password
              </label>
              <input
                id={confirmId}
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 text-sm bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-lg cursor-pointer disabled:opacity-50 font-semibold transition-colors"
            >
              {loading ? 'Updating…' : 'Update Password'}
            </button>
          </form>
        )}

        {message && (
          <p
            role={message.type === 'error' ? 'alert' : 'status'}
            className={`mt-4 text-sm text-center font-medium rounded-lg px-3 py-2 border ${
              message.type === 'success'
                ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900'
                : 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900'
            }`}
          >
            {message.text}
          </p>
        )}

        <div className="mt-6 text-center">
          <Link
            href="/"
            className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors underline text-sm"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
