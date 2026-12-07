import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { badgeTotal, loadWorkCounts, sectionTotals, sumTotals, type SectionTotals, type WorkCount } from './work';
import { onWorkDone } from './workSignal';

type State = { status: 'loading' } | { status: 'ready'; counts: WorkCount[] } | { status: 'notInstalled' } | { status: 'failed' };

interface WorkValue {
  state: State;
  /** Goes up by one every time the numbers have been reloaded; the inbox page reloads its rows when it changes. */
  version: number;
  /** Items in "To post" and "To review or approve", in every company (the menu badge). */
  badge: number;
  /** All items in all four sections. */
  total: number;
  /** The four section numbers of one company (all zeros when it has no items). */
  forCompany: (companyId: string) => SectionTotals;
  refresh: () => void;
}

const WorkContext = createContext<WorkValue | null>(null);

/** Reload the numbers once a minute (while the app is on screen), when the person comes back, and after every action. */
const POLL_MS = 60_000;
/** Coming back to the tab asks for fresh numbers, but never more than this often. */
const FOCUS_GAP_MS = 5_000;

export function WorkProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  const lastLoad = useRef(0);
  const latest = useRef(0);

  const refresh = useCallback(() => {
    const mine = ++latest.current;
    lastLoad.current = Date.now();
    void loadWorkCounts().then((result) => {
      if (mine !== latest.current) return; // a newer request is already on its way
      if (result.status === 'ok') setState({ status: 'ready', counts: result.rows });
      // A failed reload keeps the numbers already on screen; only the very first load shows the failure.
      else setState((prev) => (prev.status === 'ready' ? prev : { status: result.status }));
      setVersion((v) => v + 1);
    });
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, POLL_MS);
    const comeBack = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current >= FOCUS_GAP_MS) refresh();
    };
    document.addEventListener('visibilitychange', comeBack);
    window.addEventListener('focus', comeBack);
    const stopListening = onWorkDone(() => refresh());
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', comeBack);
      window.removeEventListener('focus', comeBack);
      stopListening();
    };
  }, [refresh]);

  const value = useMemo<WorkValue>(() => {
    const counts = state.status === 'ready' ? state.counts : [];
    return {
      state,
      version,
      badge: badgeTotal(counts),
      total: sumTotals(sectionTotals(counts, null)),
      forCompany: (companyId) => sectionTotals(counts, companyId),
      refresh,
    };
  }, [state, version, refresh]);

  return <WorkContext.Provider value={value}>{children}</WorkContext.Provider>;
}

const OFF: WorkValue = {
  state: { status: 'failed' },
  version: 0,
  badge: 0,
  total: 0,
  forCompany: () => ({ to_post: 0, to_review: 0, returned: 0, drafts: 0 }),
  refresh: () => undefined,
};

/** Outside the app shell (the client portal) there is no inbox: everything reads as empty. */
// eslint-disable-next-line react-refresh/only-export-components
export function useWork(): WorkValue {
  return useContext(WorkContext) ?? OFF;
}
