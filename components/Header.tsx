'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';
import { useToast } from './ToastProvider';

const Header: React.FC = () => {
  const { userEmail, isAuthLoading, isConfigured, signOut } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const { error } = await signOut();
      if (error) {
        showToast({ message: `Could not sign out: ${error}`, variant: 'error' });
      } else {
        showToast({ message: 'Signed out.', variant: 'info' });
      }
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header className="w-full max-w-3xl mx-auto mb-6 sm:mb-10">
      <div className="flex items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer shadow-xs"
        >
          {resolvedTheme === 'dark' ? (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
              <span>Light</span>
            </>
          ) : (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
              <span>Dark</span>
            </>
          )}
        </button>

        <div className="flex items-center gap-2 min-w-0">
          {isAuthLoading ? (
            <div className="h-8 w-20 rounded-lg bg-zinc-200 dark:bg-zinc-800 animate-pulse" aria-hidden="true" />
          ) : userEmail ? (
            <>
              <span
                className="hidden sm:inline-block max-w-[200px] truncate rounded-lg bg-zinc-200/70 dark:bg-zinc-800/80 px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-300"
                title={userEmail}
              >
                {userEmail}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="px-3 py-1.5 text-xs sm:text-sm font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </>
          ) : isConfigured ? (
            <Link
              href="/sign-in"
              className="px-4 py-1.5 text-xs sm:text-sm font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-lg transition-colors"
            >
              Sign in
            </Link>
          ) : (
            <span className="rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-xs text-amber-800 dark:text-amber-300">
              Local Mode
            </span>
          )}
        </div>
      </div>

      <div className="text-center">
        <Link href="/" className="inline-block group">
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 group-hover:opacity-90 transition-opacity">
            Self Fuel
          </h1>
        </Link>
        <p className="text-zinc-500 dark:text-zinc-400 mt-1.5 text-sm sm:text-base">
          Your vault of motivation.
        </p>
      </div>
    </header>
  );
};

export default Header;
