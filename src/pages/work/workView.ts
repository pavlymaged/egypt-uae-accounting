import type { Section } from './work';

/*
 * Where the person was in the inbox, kept for this browser tab only.
 * When an item is opened from the inbox, `restore` is switched on; the next time the inbox opens it puts the company,
 * the search words, the open or closed sections and the scroll position back, switches `restore` off, and so
 * "back to the inbox" lands in the same place. A visit from the menu starts fresh.
 */
const KEY = 'thalatha.work.view';
const LANDED_KEY = 'thalatha.work.landed';

export interface WorkView {
  company: string;
  query: string;
  collapsed: Partial<Record<Section, boolean>>;
  scrollY: number;
  restore: boolean;
}

const BLANK: WorkView = { company: '', query: '', collapsed: {}, scrollY: 0, restore: false };

export function readWorkView(): WorkView {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return BLANK;
    const parsed = JSON.parse(raw) as Partial<WorkView>;
    return {
      company: typeof parsed.company === 'string' ? parsed.company : '',
      query: typeof parsed.query === 'string' ? parsed.query : '',
      collapsed: parsed.collapsed && typeof parsed.collapsed === 'object' ? parsed.collapsed : {},
      scrollY: typeof parsed.scrollY === 'number' ? parsed.scrollY : 0,
      restore: parsed.restore === true,
    };
  } catch {
    return BLANK;
  }
}

export function writeWorkView(patch: Partial<WorkView>): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...readWorkView(), ...patch }));
  } catch {
    // Private windows and blocked storage: the inbox simply starts fresh next time.
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// "Landing": on a phone, a staff member who signs in sees the inbox first (when it has items), once per sign-in.
// ---------------------------------------------------------------------------------------------------------------------

/** Kept in memory as well, so that blocked browser storage cannot send the person back to the inbox again and again. */
let landedInMemory: string | null = null;

/** Has the landing already happened for this sign-in? (`who` names the sign-in: user and sign-in time.) */
export function hasLanded(who: string): boolean {
  if (landedInMemory === who) return true;
  try {
    return sessionStorage.getItem(LANDED_KEY) === who;
  } catch {
    return false;
  }
}

export function markLanded(who: string): void {
  landedInMemory = who;
  try {
    sessionStorage.setItem(LANDED_KEY, who);
  } catch {
    // Memory alone is enough until the page is reloaded.
  }
}

/** Sign-out: nothing the inbox kept for this browser tab may reach the next person who signs in. */
export function forgetWorkSession(): void {
  landedInMemory = null;
  try {
    sessionStorage.removeItem(KEY);
    sessionStorage.removeItem(LANDED_KEY);
  } catch {
    // Nothing to forget.
  }
}
