import type { Session } from '@supabase/supabase-js';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../../auth/SessionProvider';
import { Spinner } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import { WORK_PATH } from './WorkReturn';
import { useWork } from './WorkProvider';
import { hasLanded, markLanded } from './workView';

/** A phone-sized screen; the same breakpoint the rest of the app calls "small". */
const PHONE = '(max-width: 767px)';

function onPhone(): boolean {
  try {
    return window.matchMedia(PHONE).matches;
  } catch {
    return false;
  }
}

/** Names one sign-in: who, and when they signed in. */
function signInOf(session: Session | null): string {
  return session ? `${session.user.id}:${session.user.last_sign_in_at ?? ''}` : '';
}

/**
 * Wraps the staff dashboard. On a phone, the first time the dashboard opens after signing in, a staff member whose inbox
 * has items is taken to My Work instead; with nothing waiting they see the usual dashboard. It happens once per sign-in:
 * afterwards "Dashboard" in the menu is the dashboard. On a larger screen nothing changes.
 */
export function PhoneLanding({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { session } = useSession();
  const work = useWork();
  const who = signInOf(session);
  const [phase, setPhase] = useState<'deciding' | 'stay' | 'go'>(() => (who !== '' && !hasLanded(who) && onPhone() ? 'deciding' : 'stay'));
  const status = work.state.status;
  const total = work.total;

  // Decide once, as soon as the numbers are known; later changes in the numbers never move the person.
  useEffect(() => {
    if (phase !== 'deciding' || status === 'loading') return;
    markLanded(who);
    setPhase(status === 'ready' && total > 0 ? 'go' : 'stay');
  }, [phase, status, total, who]);

  if (phase === 'deciding') return <Spinner label={t('common.loading')} />;
  if (phase === 'go') return <Navigate to={WORK_PATH} replace />;
  return <>{children}</>;
}

/**
 * Rendered once in the app shell. When the first screen of a sign-in is not the dashboard (a bookmark, a link),
 * the person has already chosen where to start, so the phone landing is used up.
 */
export function LandingGuard() {
  const { session } = useSession();
  const location = useLocation();
  const first = useRef(true);
  const path = location.pathname;
  const who = signInOf(session);

  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    if (who !== '' && path !== '/') markLanded(who);
  }, [path, who]);

  return null;
}
