'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isSupabaseConfigured, supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../components/AuthProvider';

const SignInPage: React.FC = () => {
  const router = useRouter();
  const { userId } = useAuth();

  const emailId = useId();
  const passwordId = useId();
  const resetEmailId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showResetForm, setShowResetForm] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (userId) {
      router.replace('/');
    }
  }, [userId, router]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured) {
      setError('Authentication is unavailable because Supabase environment variables are not configured.');
      return;
    }

    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
      } else {
        router.replace('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured) {
      setError('Password reset is unavailable because Supabase is not configured.');
      return;
    }

    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (resetError) {
        setError(resetError.message);
      } else {
        setResetSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email right now.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-sm focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-300 focus:outline-none';

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-block">
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
              Self Fuel
            </h1>
          </Link>
          <p className="text-zinc-500 dark:text-zinc-400 mt-2 text-sm">
            Your vault of motivation.
          </p>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          {showResetForm ? (
            <>
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-1 text-center">
                Reset Password
              </h2>
              <p className="text-zinc-500 dark:text-zinc-400 text-sm text-center mb-6">
                Enter your email and we&apos;ll send you a password reset link.
              </p>

              {resetSent ? (
                <div className="text-center space-y-4">
                  <p
                    role="status"
                    className="text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-4 py-3 text-sm font-medium"
                  >
                    Reset link sent! Check your email inbox and spam folder.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowResetForm(false);
                      setResetSent(false);
                      setError(null);
                    }}
                    className="text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors underline cursor-pointer text-sm"
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : (
                <>
                  <form onSubmit={handleResetPassword} className="flex flex-col gap-4">
                    <div>
                      <label
                        htmlFor={resetEmailId}
                        className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
                      >
                        Email
                      </label>
                      <input
                        id={resetEmailId}
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className={inputClass}
                      />
                    </div>

                    {error && (
                      <p
                        role="alert"
                        className="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 text-sm font-medium"
                      >
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2.5 text-sm bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-lg cursor-pointer disabled:opacity-50 font-semibold transition-colors"
                    >
                      {loading ? 'Sending…' : 'Send Reset Link'}
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => {
                      setShowResetForm(false);
                      setError(null);
                    }}
                    className="mt-4 w-full text-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors underline cursor-pointer text-sm"
                  >
                    Back to Sign In
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-1 text-center">
                Welcome back
              </h2>
              <p className="text-zinc-500 dark:text-zinc-400 text-sm text-center mb-6">
                Sign in to sync your motivation vault across devices.
              </p>

              <form onSubmit={handleSignIn} className="flex flex-col gap-4">
                <div>
                  <label
                    htmlFor={emailId}
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
                  >
                    Email
                  </label>
                  <input
                    id={emailId}
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor={passwordId}
                    className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id={passwordId}
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    className={inputClass}
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 text-sm font-medium"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2.5 text-sm bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-lg cursor-pointer disabled:opacity-50 font-semibold transition-colors"
                >
                  {loading ? 'Signing in…' : 'Sign In'}
                </button>
              </form>

              <div className="mt-5 flex flex-col items-center gap-2.5 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetForm(true);
                    setError(null);
                  }}
                  className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Don&apos;t have an account?{' '}
                  <Link
                    href="/sign-up"
                    className="text-zinc-900 dark:text-zinc-100 font-medium underline hover:opacity-80 transition-opacity"
                  >
                    Sign up
                  </Link>
                </p>
              </div>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
          <Link href="/" className="hover:text-zinc-800 dark:hover:text-zinc-200 underline">
            ← Continue using local mode without an account
          </Link>
        </p>
      </div>
    </div>
  );
};

export default SignInPage;
