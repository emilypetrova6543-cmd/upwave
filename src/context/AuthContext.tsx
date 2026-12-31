import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { User } from '@/types/membership';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { getRegistrationBonus, isSuperAdmin, SUPER_ADMIN_LOGIN_EMAIL } from '@/lib/userStore';
import { detectAndUpdateLocation } from '@/lib/geoLocation';
import { resolveLoginTarget } from '@/lib/authLoginResolver';
import { fetchAccountRole, isAdminRole } from '@/lib/adminAccess';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  impersonating: boolean;
  impersonatedUserId: string | null;
  startImpersonation: (userId: string) => Promise<void>;
  stopImpersonation: () => void;
  login: (identifier: string, password: string) => Promise<{ success: boolean; error?: string; redirectTo?: string }>;
  signup: (data: { name: string; username: string; email: string; password: string; transactionPassword: string; referralCode?: string; phone?: string }) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const AUTH_PROFILE_SELECT = 'user_id, name, username, email, role, membership, joined_at, avatar_url, status';

interface EdgeCredentialLoginResponse {
  success: boolean;
  error?: string;
  session?: {
    access_token: string;
    refresh_token: string;
  } | null;
  user?: {
    id: string;
    email?: string | null;
  } | null;
  profile?: any | null;
}

function clearStoredAuthState() {
  if (typeof window === 'undefined') return;

  const storageTargets = [window.localStorage, window.sessionStorage];

  storageTargets.forEach((storage) => {
    const keysToRemove: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key) continue;

      if (
        key === 'supabase.auth.token'
        || (key.startsWith('sb-') && (key.includes('auth-token') || key.includes('code-verifier')))
      ) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach((key) => storage.removeItem(key));
  });
}

function isRetryableAuthFailure(error: unknown): boolean {
  const status = Number((error as { status?: number } | null)?.status ?? 0);
  const message = String((error as { message?: string } | null)?.message ?? '').toLowerCase();

  return status >= 500
    || message.includes('timed out')
    || message.includes('authretryablefetcherror')
    || message.includes('upstream request timeout')
    || message.includes('failed to fetch');
}

function getLoginErrorMessage(error: unknown): string {
  if (isRetryableAuthFailure(error)) {
    return 'Login timed out. Please try again now.';
  }

  const message = String((error as { message?: string } | null)?.message ?? '').trim();
  return message && message !== '{}' ? message : 'Invalid credentials';
}

function isCredentialFailureMessage(message: string | undefined): boolean {
  const normalized = String(message ?? '').trim().toLowerCase();
  return normalized.includes('invalid credentials')
    || normalized.includes('account not found')
    || normalized.includes('missing credentials')
    || normalized.includes('suspended');
}

function mapProfileToUser(profile: any): User {
  const isConfiguredSuperAdmin = profile.email?.trim().toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL;
  return {
    id: profile.user_id,
    name: profile.name,
    username: profile.username,
    email: profile.email,
    role: profile.role === 'super_admin' || isConfiguredSuperAdmin
      ? 'super_admin'
      : isAdminRole(profile.role) ? 'admin' : 'user',
    membership: profile.membership as User['membership'],
    joinedAt: profile.joined_at?.split('T')[0] || '',
    avatar: profile.avatar_url || undefined,
  };
}

function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem('dm_user');
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch { return null; }
}

function writeCachedUser(u: User | null) {
  try {
    if (u) localStorage.setItem('dm_user', JSON.stringify(u));
    else localStorage.removeItem('dm_user');
  } catch { /* ignore */ }
}

function hasStoredAuthSession(): boolean {
  if (typeof window === 'undefined') return false;

  return [window.localStorage, window.sessionStorage].some((storage) => {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith('sb-') && key.includes('auth-token') && storage.getItem(key)) {
        return true;
      }
    }
    return false;
  });
}

function mapSessionToFallbackUser(sessionUser: Session['user'], cached: User | null): User {
  if (cached?.id === sessionUser.id) return cached;

  const metadata = (sessionUser.user_metadata ?? {}) as Record<string, string | undefined>;
  const email = sessionUser.email ?? metadata.email ?? '';
  const displayName = metadata.name || metadata.full_name || email.split('@')[0] || 'User';

  return {
    id: sessionUser.id,
    name: displayName,
    username: metadata.username || email.split('@')[0] || displayName,
    email,
    role: 'user',
    membership: 'normal',
    joinedAt: new Date().toISOString().split('T')[0],
    avatar: metadata.avatar_url,
  };
}

function clearPopupSeenState(userId?: string) {
  if (typeof window === 'undefined') return;

  if (userId) {
    window.sessionStorage.removeItem(`dm_popup_seen_${userId}`);
    return;
  }

  const keysToRemove: string[] = [];
  for (let index = 0; index < window.sessionStorage.length; index += 1) {
    const key = window.sessionStorage.key(index);
    if (key?.startsWith('dm_popup_seen_')) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach((key) => window.sessionStorage.removeItem(key));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Restore the cached user immediately so a page refresh keeps the user on
  // the same page without flashing the login screen. The Supabase session is
  // re-validated in the background below.
  const cachedUser = readCachedUser();
  const [user, setUserRaw] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const setUser = React.useCallback((value: User | null | ((prev: User | null) => User | null)) => {
    setUserRaw(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      writeCachedUser(next);
      return next;
    });
  }, []);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonatedUserId, setImpersonatedUserId] = useState<string | null>(null);
  const [originalAdmin, setOriginalAdmin] = useState<User | null>(null);
  const hydrationAttemptedRef = React.useRef(false);
  const authSyncVersionRef = React.useRef(0);
  const ignoreSignedOutUntilRef = React.useRef(0);
  const loginInProgress = React.useRef(false);

  const finishLoading = useCallback(() => {
    setIsLoading(false);
  }, []);

  const withTimeout = useCallback(async <T,>(promise: PromiseLike<T>, timeoutMs: number, timeoutMessage: string): Promise<T> => {
    let timer: number | undefined;

    try {
      return await Promise.race([
        Promise.resolve(promise),
        new Promise<T>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
    }
  }, []);

  const stopAuthAutoRefresh = useCallback(() => {
    try {
      supabase.auth.stopAutoRefresh();
    } catch {
      // Ignore if auto refresh is already stopped.
    }
  }, []);

  const startAuthAutoRefresh = useCallback(() => {
    try {
      supabase.auth.startAutoRefresh();
    } catch {
      // Ignore if auto refresh cannot be started here.
    }
  }, []);

  const resetLocalAuthState = useCallback(async (skipVersionBump = false, suppressSignedOutEvent = false) => {
    if (!skipVersionBump) {
      authSyncVersionRef.current += 1;
    }

    if (suppressSignedOutEvent) {
      ignoreSignedOutUntilRef.current = Date.now() + 4000;
    }

    stopAuthAutoRefresh();
    clearStoredAuthState();

    try {
      await withTimeout(supabase.auth.signOut({ scope: 'local' }), 700, 'Local sign out timed out');
    } catch {
      // Ignore local cleanup failures — removing persisted auth state is enough.
    }

    clearStoredAuthState();
    setUser(null);
  }, [stopAuthAutoRefresh, withTimeout]);

  const signInWithPasswordResilient = useCallback(async (email: string, password: string) => {
    let result = await withTimeout(
      supabase.auth.signInWithPassword({ email, password }),
      2200,
      'Password sign in timed out',
    );

    if (!result.error || !isRetryableAuthFailure(result.error)) {
      return result;
    }

    authSyncVersionRef.current += 1;
    await resetLocalAuthState(true);
    result = await withTimeout(
      supabase.auth.signInWithPassword({ email, password }),
      1600,
      'Password sign in timed out',
    );
    return result;
  }, [resetLocalAuthState, withTimeout]);

  // Load profile from backend when session exists
  const loadProfile = useCallback(async (userId: string, applyToState = true): Promise<any> => {
    const { data: profile, error } = await withTimeout(
      supabase
        .from('profiles')
        .select(AUTH_PROFILE_SELECT)
        .eq('user_id', userId)
        .maybeSingle(),
      4000,
      'Profile lookup timed out',
    );
    if (error) throw error;

    if (profile) {
      const profileRole = profile.role;
      try {
        profile.role = await fetchAccountRole(userId, profile.role);
      } catch (error) {
        console.warn('Failed to resolve account role; using the profile role.', error);
        profile.role = profileRole === 'super_admin'
          ? 'super_admin'
          : isAdminRole(profileRole) ? 'admin' : 'user';
      }
    }
    if (profile && applyToState) {
      setUser(mapProfileToUser(profile));
    }
    return profile ?? null;
  }, [withTimeout]);

  // Live-sync the signed-in user's level (and basic profile fields) across devices.
  const liveUserId = user?.id;
  useEffect(() => {
    if (!liveUserId) return;
    const applyProfile = (row: any) => {
      if (!row || row.user_id !== liveUserId) return;
      setUserRaw(prev => {
        if (!prev || prev.id !== liveUserId) return prev;
        const next = {
          ...prev,
          membership: (row.membership ?? prev.membership) as User['membership'],
          name: row.name ?? prev.name,
          username: row.username ?? prev.username,
          email: row.email ?? prev.email,
          avatar: row.avatar_url || prev.avatar,
        };
        if (next.membership === prev.membership && next.name === prev.name && next.username === prev.username
          && next.email === prev.email && next.avatar === prev.avatar) return prev;
        try { localStorage.setItem('dm_user', JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    };
    const refresh = async () => {
      const { data } = await supabase.from('profiles').select(AUTH_PROFILE_SELECT).eq('user_id', liveUserId).maybeSingle();
      if (data) applyProfile(data);
    };
    const channel = supabase
      .channel(`live-profile-${liveUserId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `user_id=eq.${liveUserId}` },
        (payload) => applyProfile(payload.new))
      .subscribe();
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(refresh, 30000);
    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [liveUserId]);

  // Restore session on app load so refreshing keeps the user on the same page.
  useEffect(() => {
    let mounted = true;

    void (async () => {
      const syncVersion = authSyncVersionRef.current;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!mounted || syncVersion !== authSyncVersionRef.current) return;
        if (!session?.user) { setUser(null); return; }
        if (session?.user) {
          try {
            const profile = await loadProfile(session.user.id, false);
            if (!mounted || syncVersion !== authSyncVersionRef.current) return;
            if (profile) {
              const mapped = mapProfileToUser(profile);
              setUser(mapped);

            } else {
              setUser(mapSessionToFallbackUser(session.user, readCachedUser()));
            }
          } catch (error) {
            if (!mounted || syncVersion !== authSyncVersionRef.current) return;
            console.warn('Unable to load the signed-in user profile; keeping the current user state.', error);
          }
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        if (Date.now() < ignoreSignedOutUntilRef.current) return;
        setUser(null);
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') && session?.user) {
        if (loginInProgress.current) return;
        const syncVersion = ++authSyncVersionRef.current;
        void (async () => {
          try {
            const profile = await loadProfile(session.user.id, false);
            if (!mounted || syncVersion !== authSyncVersionRef.current) return;
            if (profile) {
              const mapped = mapProfileToUser(profile);
              setUser(mapped);

            } else {
              setUser(mapSessionToFallbackUser(session.user, readCachedUser()));
            }
          } catch (error) {
            if (!mounted || syncVersion !== authSyncVersionRef.current) return;
            console.warn('Unable to refresh the signed-in user profile; keeping the current user state.', error);
          }
        })();
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const login = useCallback(async (identifier: string, password: string): Promise<{ success: boolean; error?: string; redirectTo?: string }> => {
    if (loginInProgress.current) return { success: false, error: 'Login already in progress' };
    loginInProgress.current = true;
    try {
      const trimmedIdentifier = identifier.trim();
      const normalizedIdentifier = trimmedIdentifier.toLowerCase();

      authSyncVersionRef.current += 1;
      hydrationAttemptedRef.current = true;
      await resetLocalAuthState(true, true);
      finishLoading();

      // --- Helper: after successful signInWithPassword, load profile & navigate ---
      const finalizeLogin = async (
        authUser: { id: string; email?: string | null },
        prefetchedProfile?: any | null,
      ): Promise<{ success: boolean; error?: string; redirectTo?: string }> => {
        try {
          const profile = await withTimeout(
            loadProfile(authUser.id, false),
            4000,
            'Account profile lookup timed out',
          );

          if (profile?.status === 'suspended') {
            await withTimeout(
              supabase.auth.signOut(),
              4000,
              'Sign out after suspended account timed out',
            );
            return { success: false, error: 'Your account has been suspended. Please contact support.' };
          }

          if (!profile) {
            return { success: false, error: 'Unable to load account profile' };
          }

          const isConfiguredAdminEmail = [profile.email, authUser.email]
            .some(email => email?.trim().toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL);
          const isAdmin = isAdminRole(profile.role) || isConfiguredAdminEmail;
          const mappedUser = mapProfileToUser(profile);
          if (isConfiguredAdminEmail || profile.role === 'super_admin') mappedUser.role = 'super_admin';
          else if (isAdmin) mappedUser.role = 'admin';
          setUser(mappedUser);

          void detectAndUpdateLocation(authUser.id);
          clearPopupSeenState(authUser.id);
          startAuthAutoRefresh();
          return { success: true, redirectTo: isAdmin ? '/admin' : '/dashboard' };
        } catch (error) {
          console.error('Failed to finalize login.', error);
          return { success: false, error: getLoginErrorMessage(error) };
        }
      };

      // --- 2. Direct email login ---
      if (trimmedIdentifier.includes('@')) {
        const { data: directAuth, error } = await signInWithPasswordResilient(trimmedIdentifier, password);
        if (!error && directAuth.user) return finalizeLogin(directAuth.user);
        if (error && isRetryableAuthFailure(error)) {
          return { success: false, error: getLoginErrorMessage(error) };
        }
        // Don't return yet — the profile email may differ from the auth email
      }

      // --- 3. Resolve username/email via backend (handles training accounts too) ---
      const resolved = await resolveLoginTarget(trimmedIdentifier);
      const resolvedEmail = resolved?.email?.trim();

      if (!resolvedEmail) {
        return { success: false, error: 'Invalid credentials' };
      }

      // Only skip if the resolved email is identical to what we already tried
      const alreadyTriedDirectEmail =
        trimmedIdentifier.includes('@')
        && resolvedEmail.toLowerCase() === normalizedIdentifier;

      if (!alreadyTriedDirectEmail) {
        const { data: authData, error } = await signInWithPasswordResilient(resolvedEmail, password);
        if (!error && authData.user) {
          return finalizeLogin(authData.user, resolved?.profile);
        }
        if (error && isRetryableAuthFailure(error)) {
          return { success: false, error: getLoginErrorMessage(error) };
        }
      }

      return { success: false, error: 'Invalid credentials' };
    } catch (error) {
      console.error('Login failed while loading the account profile.', error);
      return { success: false, error: getLoginErrorMessage(error) };
    } finally {
      loginInProgress.current = false;
    }
  }, [finishLoading, loadProfile, resetLocalAuthState, signInWithPasswordResilient, startAuthAutoRefresh, withTimeout]);

  const signup = useCallback(async (data: { name: string; username: string; email: string; password: string; transactionPassword: string; referralCode?: string; phone?: string }): Promise<{ success: boolean; error?: string }> => {
    const bonus = getRegistrationBonus();

    const { data: authData, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          name: data.name,
          username: data.username,
          transaction_password: data.transactionPassword,
          initial_balance: bonus.enabled ? bonus.amount : 0,
        },
      },
    });

    if (error) return { success: false, error: error.message };
    if (!authData.user) return { success: false, error: 'Signup failed' };

    // Update profile with additional fields (phone, referral)
    const updates: { phone?: string; referred_by?: string; balance?: number } = {};
    if (data.phone) updates.phone = data.phone;
    if (data.referralCode) updates.referred_by = data.referralCode;
    if (bonus.enabled) updates.balance = bonus.amount;

    if (Object.keys(updates).length > 0) {
      await supabase
        .from('profiles')
        .update(updates)
        .eq('user_id', authData.user.id);
    }

    // Ensure user is signed in immediately after signup (no email verification required)
    if (!authData.session) {
      try {
        await supabase.auth.signInWithPassword({ email: data.email, password: data.password });
      } catch {
        // ignore — loadProfile below may still succeed if session was created
      }
    }
    try {
      await loadProfile(authData.user.id);
    } catch {
      // ignore
    }
    detectAndUpdateLocation(authData.user.id);

    // Flag bonus for first-login popup
    if (bonus.enabled && bonus.amount > 0) {
      try {
        localStorage.setItem(`dm_bonus_pending_${authData.user.id}`, String(bonus.amount));
      } catch {}
    }

    return { success: true };
  }, [loadProfile]);

  const logout = useCallback(async () => {
    const currentUserId = user?.id;
    if (currentUserId) clearPopupSeenState(currentUserId);
    setUser(null);
    localStorage.removeItem('dm_user');
    await resetLocalAuthState(true);
  }, [resetLocalAuthState, user]);

  const updateUser = useCallback((updates: Partial<User>) => {
    setUser(prev => {
      if (!prev) return prev;
      const updated = { ...prev, ...updates };

      // If not super admin, update in Supabase
      if (!isSuperAdmin(prev.id, prev.email, prev.role)) {
        const profileUpdates: { name?: string; username?: string; email?: string; membership?: string; avatar_url?: string } = {};
        if (updates.name) profileUpdates.name = updates.name;
        if (updates.username) profileUpdates.username = updates.username;
        if (updates.email) profileUpdates.email = updates.email;
        if (updates.membership) profileUpdates.membership = updates.membership;
        if (updates.avatar !== undefined) profileUpdates.avatar_url = updates.avatar;
        if (Object.keys(profileUpdates).length > 0) {
          supabase.from('profiles').update(profileUpdates).eq('user_id', prev.id).then();
        }
      }
      return updated;
    });
  }, []);

  const startImpersonation = useCallback(async (userId: string) => {
    if (!user || !isAdminRole(await fetchAccountRole(user.id))) return;
    // Save the current admin user
    setOriginalAdmin(user);
    setImpersonatedUserId(userId);
    setImpersonating(true);

    // Load the target user's profile and set it as current user
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (profile) {
      const impersonatedUser: User = {
        id: profile.user_id,
        name: profile.name,
        username: profile.username,
        email: profile.email,
        role: 'user', // Always show as user when impersonating
        membership: profile.membership as User['membership'],
        joinedAt: profile.joined_at?.split('T')[0] || '',
        avatar: profile.avatar_url || undefined,
      };
      setUser(impersonatedUser);
    }
  }, [user]);

  const stopImpersonation = useCallback(() => {
    if (originalAdmin) {
      setUser(originalAdmin);
      setOriginalAdmin(null);
    }
    setImpersonating(false);
    setImpersonatedUserId(null);
  }, [originalAdmin]);

  const refreshProfile = useCallback(async () => {
    if (!user || isSuperAdmin(user.id, user.email, user.role) || impersonating) return;
    await loadProfile(user.id);
  }, [user, loadProfile, impersonating]);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, signup, logout, updateUser, refreshProfile, impersonating, impersonatedUserId, startImpersonation, stopImpersonation }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
