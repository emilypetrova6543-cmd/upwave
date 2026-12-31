import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { fetchProfile } from '@/lib/profileStore';

interface BalanceState {
  balance: number;
  onHoldBalance: number;
  loaded: boolean;
}

interface BalanceContextType extends BalanceState {
  refreshBalance: () => Promise<void>;
}

const CACHE_KEY = 'dm_balance_cache';

function readCache(userId: string): BalanceState | null {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return { balance: parsed.balance ?? 0, onHoldBalance: parsed.onHoldBalance ?? 0, loaded: true };
  } catch { return null; }
}

function writeCache(userId: string, state: BalanceState) {
  try {
    localStorage.setItem(`${CACHE_KEY}_${userId}`, JSON.stringify({ balance: state.balance, onHoldBalance: state.onHoldBalance }));
  } catch { /* ignore */ }
}

const BalanceContext = createContext<BalanceContextType>({
  balance: 0,
  onHoldBalance: 0,
  loaded: false,
  refreshBalance: async () => {},
});

export function BalanceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<BalanceState>({ balance: 0, onHoldBalance: 0, loaded: false });
  const mountedRef = useRef(true);

  const fetchBalanceFromDB = useCallback(async () => {
    if (!user) return false;
    const profile = await fetchProfile(user.id, true);
    if (!profile || !mountedRef.current) return false;
    const next: BalanceState = {
      balance: profile.balance,
      onHoldBalance: profile.on_hold_balance,
      loaded: true,
    };
    setState(next);
    writeCache(user.id, next);
    return true;
  }, [user]);

  const refreshBalance = useCallback(async () => {
    const refreshed = await fetchBalanceFromDB();
    if (user && !refreshed) throw new Error('Unable to refresh the current profile balance.');
  }, [fetchBalanceFromDB, user]);

  // On mount / user change: read cache immediately, then fetch from DB
  useEffect(() => {
    mountedRef.current = true;
    if (!user) {
      setState({ balance: 0, onHoldBalance: 0, loaded: false });
      return;
    }

    // Instant: read cached balance
    const cached = readCache(user.id);
    if (cached) setState(cached);

    // Then fetch fresh
    fetchBalanceFromDB();

    return () => { mountedRef.current = false; };
  }, [user, fetchBalanceFromDB]);

  // Realtime subscription
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`balance-global-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'profiles',
        filter: `user_id=eq.${user.id}`,
      }, (payload: any) => {
        // Try to extract balance directly from payload for instant update
        const newRow = payload?.new;
        if (newRow && typeof newRow.balance === 'number') {
          const next: BalanceState = {
            balance: Number(newRow.balance),
            onHoldBalance: Number(newRow.on_hold_balance ?? 0),
            loaded: true,
          };
          setState(next);
          if (user) writeCache(user.id, next);
        } else {
          // Fallback: refetch
          fetchBalanceFromDB();
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, fetchBalanceFromDB]);

  return (
    <BalanceContext.Provider value={{ ...state, refreshBalance }}>
      {children}
    </BalanceContext.Provider>
  );
}

export function useBalance() {
  return useContext(BalanceContext);
}
