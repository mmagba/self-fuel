'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

interface AuthContextValue {
  user: User | null;
  userId: string | null;
  userEmail: string | null;
  isAuthLoading: boolean;
  isConfigured: boolean;
  signOut: () => Promise<{ error?: string }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let active = true;

    const hydrate = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!active) return;

        if (!sessionData.session) {
          setUser(null);
          setIsAuthLoading(false);
          return;
        }

        // Fast optimistic hydration, then verify session authenticity via getUser()
        setUser(sessionData.session.user);
        setIsAuthLoading(false);

        const { data: userData, error } = await supabase.auth.getUser();
        if (!active) return;
        if (error) {
          setUser(null);
        } else {
          setUser(userData.user ?? null);
        }
      } catch (err) {
        console.error('Auth hydration failed:', err);
        if (active) {
          setUser(null);
          setIsAuthLoading(false);
        }
      }
    };

    hydrate();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      setIsAuthLoading(false);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async (): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured) return {};
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { error: error.message };
    }
    setUser(null);
    return {};
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      userId: user?.id ?? null,
      userEmail: user?.email ?? null,
      isAuthLoading,
      isConfigured: isSupabaseConfigured,
      signOut,
    }),
    [user, isAuthLoading, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
