import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { TranslationKey } from '../i18n/en';
import { supabase } from '../lib/supabase';
import { forgetWorkSession } from '../pages/work/workView';
import { STAFF_COLUMNS, type CompanyMembership, type PortalMe, type StaffMember } from '../types';

export type Identity =
  | { kind: 'staff'; staff: StaffMember; aal2: boolean; hasVerifiedFactor: boolean; mfaRequired: boolean }
  | { kind: 'company'; memberships: CompanyMembership[] }
  | { kind: 'client'; portal: PortalMe }
  | { kind: 'error' };

type Status = 'loading' | 'signedOut' | 'mustChangePassword' | 'ready';

interface SessionValue {
  status: Status;
  session: Session | null;
  identity: Identity | null;
  notice: TranslationKey | null;
  clearNotice: () => void;
  recovery: boolean;
  activeCompany: CompanyMembership | null;
  chooseCompany: (companyId: string) => void;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  finishPasswordChange: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);
const COMPANY_KEY = 'thalatha.activeCompany';
const NOTICE_KEY = 'thalatha.notice';
const SIGN_OUT_CAP_MS = 3_000;

function takeStoredNotice(): TranslationKey | null {
  const stored = sessionStorage.getItem(NOTICE_KEY);
  sessionStorage.removeItem(NOTICE_KEY);
  return stored === 'firstpw.changed' ? stored : null;
}

function clearStoredAuthTokens() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('sb-') && key.endsWith('-auth-token')) localStorage.removeItem(key);
  }
}

function mustChangePassword(session: Session): boolean {
  return session.user.app_metadata?.must_change_password === true;
}

// The database decides whether staff must enter the authenticator code: one switch, read by the database gate and by this app.
// A database that does not have the switch yet means "required" (the safe default). Any other failure is an error, never "not required".
function readTwoStepRequired(data: unknown, error: { code?: string; message?: string } | null): boolean | null {
  if (error) {
    const notInstalled = error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? '');
    return notInstalled ? true : null;
  }
  return data !== false;
}

async function resolveIdentity(userId: string): Promise<Identity | 'disabled' | 'noAccess'> {
  const staffRes = await supabase.from('staff_members').select(STAFF_COLUMNS).eq('user_id', userId).maybeSingle();
  if (staffRes.error) return { kind: 'error' };

  if (staffRes.data) {
    const staff = staffRes.data as StaffMember;
    if (!staff.is_active) return 'disabled';
    const [aalRes, factorsRes, requiredRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
      supabase.rpc('two_step_required'),
    ]);
    if (aalRes.error || factorsRes.error) return { kind: 'error' };
    const mfaRequired = readTwoStepRequired(requiredRes.data, requiredRes.error);
    if (mfaRequired === null) return { kind: 'error' };
    return {
      kind: 'staff',
      staff,
      aal2: aalRes.data.currentLevel === 'aal2',
      hasVerifiedFactor: factorsRes.data.totp.length > 0,
      mfaRequired,
    };
  }

  const memberRes = await supabase
    .from('company_users')
    .select('company_id, role, full_name, can_review_claims, can_view_reports, can_view_cash, company:companies!inner(id, code, name, status)')
    .eq('user_id', userId)
    .eq('is_active', true)
    .eq('company.is_internal', false);
  if (memberRes.error) return { kind: 'error' };

  const memberships = ((memberRes.data ?? []) as unknown as CompanyMembership[])
    .filter((m) => m.company)
    .sort((a, b) => a.company.name.localeCompare(b.company.name));
  if (memberships.length === 0) return resolveClient();
  return { kind: 'company', memberships };
}

// Neither staff nor a company user: the person may be a client of a company. The database answers a row only for a
// client whose login and company are switched on, and "not found" for everybody else.
async function resolveClient(): Promise<Identity | 'noAccess'> {
  const { data, error } = await supabase.rpc('portal_me');
  if (error) {
    const message = error.message ?? '';
    const notInstalled = error.code === 'PGRST202' || /could not find the function/i.test(message);
    if (notInstalled || /not found/i.test(message)) return 'noAccess';
    return { kind: 'error' };
  }
  const row = Array.isArray(data) ? data[0] : null;
  return row ? { kind: 'client', portal: row as PortalMe } : 'noAccess';
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(takeStoredNotice);
  const [recovery, setRecovery] = useState(false);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(() => sessionStorage.getItem(COMPANY_KEY));
  const resolvedFor = useRef<string | null>(null);

  const load = useCallback(async (current: Session | null) => {
    setSession(current);
    if (!current) {
      resolvedFor.current = null;
      setIdentity(null);
      setStatus('signedOut');
      return;
    }
    if (mustChangePassword(current)) {
      setIdentity(null);
      setStatus('mustChangePassword');
      return;
    }
    const result = await resolveIdentity(current.user.id);
    if (result === 'disabled' || result === 'noAccess') {
      setNotice(result === 'disabled' ? 'identity.disabled' : 'identity.noAccess');
      resolvedFor.current = null;
      setIdentity(null);
      await supabase.auth.signOut({ scope: 'local' });
      setSession(null);
      setStatus('signedOut');
      return;
    }
    setIdentity(result);
    setStatus('ready');
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') {
        setRecovery(false);
        forgetWorkSession();
      }
      const userId = next?.user.id ?? null;
      const forceReload =
        event === 'INITIAL_SESSION' || event === 'MFA_CHALLENGE_VERIFIED' || (next !== null && mustChangePassword(next));
      if (userId !== null && resolvedFor.current === userId && !forceReload) {
        setSession(next);
        return;
      }
      resolvedFor.current = userId;
      // Supabase calls made inside this callback can deadlock the auth lock, so run them after it returns.
      setTimeout(() => {
        void load(next);
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await load(data.session);
  }, [load]);

  const signOut = useCallback(async () => {
    sessionStorage.removeItem(COMPANY_KEY);
    forgetWorkSession();
    setActiveCompanyId(null);
    await supabase.auth.signOut({ scope: 'local' });
  }, []);

  const finishPasswordChange = useCallback(async () => {
    sessionStorage.removeItem(COMPANY_KEY);
    forgetWorkSession();
    const signedOut = await Promise.race([
      supabase.auth.signOut({ scope: 'local' }).then(({ error }) => !error, () => false),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), SIGN_OUT_CAP_MS)),
    ]);
    if (!signedOut) clearStoredAuthTokens();
    sessionStorage.setItem(NOTICE_KEY, 'firstpw.changed');
    window.location.replace('/login');
  }, []);

  const chooseCompany = useCallback((companyId: string) => {
    sessionStorage.setItem(COMPANY_KEY, companyId);
    setActiveCompanyId(companyId);
  }, []);

  const activeCompany = useMemo(() => {
    if (identity?.kind !== 'company') return null;
    if (identity.memberships.length === 1) return identity.memberships[0];
    return identity.memberships.find((m) => m.company_id === activeCompanyId) ?? null;
  }, [identity, activeCompanyId]);

  const value = useMemo<SessionValue>(
    () => ({
      status,
      session,
      identity,
      notice,
      clearNotice: () => setNotice(null),
      recovery,
      activeCompany,
      chooseCompany,
      refresh,
      signOut,
      finishPasswordChange,
    }),
    [status, session, identity, notice, recovery, activeCompany, chooseCompany, refresh, signOut, finishPasswordChange],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

export function useStaff(): StaffMember | null {
  const { identity } = useSession();
  return identity?.kind === 'staff' ? identity.staff : null;
}

export function useClientPortal(): PortalMe | null {
  const { identity } = useSession();
  return identity?.kind === 'client' ? identity.portal : null;
}
