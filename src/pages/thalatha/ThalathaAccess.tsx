import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useStaff } from '../../auth/SessionProvider';
import { supabase } from '../../lib/supabase';
import { isPlatformAdmin } from '../../types';

export type ThalathaProbe = { state: 'loading' } | { state: 'hidden' } | { state: 'failed'; retry: () => void } | { state: 'ready'; companyId: string };

const ThalathaContext = createContext<ThalathaProbe>({ state: 'hidden' });

export function ThalathaProvider({ children }: { children: ReactNode }) {
  const staff = useStaff();
  const userId = staff && isPlatformAdmin(staff.staff_role) ? staff.user_id : null;
  const [probe, setProbe] = useState<ThalathaProbe>({ state: 'hidden' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) {
      setProbe({ state: 'hidden' });
      return;
    }
    let cancelled = false;
    setProbe({ state: 'loading' });
    supabase.rpc('thalatha_company').then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        const refused = error.message?.trim().toLowerCase() === 'not found';
        return setProbe(refused ? { state: 'hidden' } : { state: 'failed', retry: () => setAttempt((a) => a + 1) });
      }
      setProbe(typeof data === 'string' && data ? { state: 'ready', companyId: data } : { state: 'hidden' });
    });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  return <ThalathaContext.Provider value={probe}>{children}</ThalathaContext.Provider>;
}

export const useThalatha = () => useContext(ThalathaContext);
