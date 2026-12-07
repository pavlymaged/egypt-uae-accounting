import type { Identity } from '../../auth/SessionProvider';
import type { TranslationKey } from '../../i18n/en';
import type { Lang } from '../../i18n/I18nProvider';
import { supabase } from '../../lib/supabase';
import { isPlatformAdmin } from '../../types';

/*
 * The My Work inbox reads only two database views: `my_work` (the items) and `my_work_counts` (the numbers).
 * The database decides who may act on what: every row is already "yours to act on". Nothing here filters rows by role,
 * hides a row, adds a row or works out a count.
 */

export const SECTIONS = ['to_post', 'to_review', 'returned', 'drafts'] as const;
export type Section = (typeof SECTIONS)[number];

/** The sections that count in the menu badge: work that other people are waiting for you to do. */
export const BADGE_SECTIONS: readonly Section[] = ['to_post', 'to_review'];

export const SECTION_TITLE: Record<Section, TranslationKey> = {
  to_post: 'work.section.to_post',
  to_review: 'work.section.to_review',
  returned: 'work.section.returned',
  drafts: 'work.section.drafts',
};

export const SECTION_CHIP: Record<Section, TranslationKey> = {
  to_post: 'work.chip.to_post',
  to_review: 'work.chip.to_review',
  returned: 'work.chip.returned',
  drafts: 'work.chip.drafts',
};

export const ACTION_LABEL: Record<string, TranslationKey> = {
  post: 'work.action.post',
  preapprove: 'work.action.preapprove',
  approve: 'work.action.approve',
  decide: 'work.action.decide',
  confirm: 'work.action.confirm',
  correct: 'work.action.correct',
  revise: 'work.action.revise',
  continue: 'work.action.continue',
};

export interface WorkRow {
  company_id: string;
  company_code: string;
  company_name: string;
  is_internal: boolean;
  section: Section;
  item_kind: 'entry' | 'site_claim' | 'quotation';
  item_id: string;
  entry_type: string | null;
  type_name: string;
  title: string | null;
  item_date: string | null;
  project_code: string | null;
  status: string | null;
  comment: string | null;
  since: string;
  person_id: string | null;
  person_name: string | null;
  action: string;
}

export interface WorkCount {
  company_id: string;
  company_code: string;
  company_name: string;
  is_internal: boolean;
  section: Section;
  items: number;
}

export const WORK_COLUMNS =
  'company_id, company_code, company_name, is_internal, section, item_kind, item_id, entry_type, type_name, title, item_date, project_code, status, comment, since, person_id, person_name, action';
export const COUNT_COLUMNS = 'company_id, company_code, company_name, is_internal, section, items';

/** The most rows the inbox loads at once; the oldest come first, so what has waited longest is never cut off. */
export const WORK_LIMIT = 1000;

export type Loaded<T> = { status: 'ok'; rows: T[] } | { status: 'notInstalled' } | { status: 'failed' };

function isSection(value: unknown): value is Section {
  return (SECTIONS as readonly string[]).includes(String(value));
}

function failure(error: { code?: string; message?: string }): Loaded<never> {
  const message = error.message ?? '';
  // The two views come from database step 17A; before it is run, the tables simply are not there.
  const missing = error.code === 'PGRST205' || error.code === '42P01' || /could not find the table|relation .* does not exist/i.test(message);
  return missing ? { status: 'notInstalled' } : { status: 'failed' };
}

export async function loadWorkCounts(): Promise<Loaded<WorkCount>> {
  const { data, error } = await supabase.from('my_work_counts').select(COUNT_COLUMNS);
  if (error) return failure(error);
  if (!Array.isArray(data)) return { status: 'failed' };
  const rows = (data as unknown as WorkCount[]).filter((r) => isSection(r.section)).map((r) => ({ ...r, items: Number(r.items) || 0 }));
  return { status: 'ok', rows };
}

export async function loadWorkRows(): Promise<Loaded<WorkRow>> {
  const { data, error } = await supabase
    .from('my_work')
    .select(WORK_COLUMNS)
    .order('since', { ascending: true })
    .order('item_id', { ascending: true })
    .limit(WORK_LIMIT);
  if (error) return failure(error);
  if (!Array.isArray(data)) return { status: 'failed' };
  return { status: 'ok', rows: (data as unknown as WorkRow[]).filter((r) => isSection(r.section)) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Numbers: read from my_work_counts, only added up here (never recounted from the rows)
// ---------------------------------------------------------------------------------------------------------------------

export type SectionTotals = Record<Section, number>;

export function emptyTotals(): SectionTotals {
  return { to_post: 0, to_review: 0, returned: 0, drafts: 0 };
}

/** Items per section, for one company or (with `null`) for all of them. */
export function sectionTotals(counts: readonly WorkCount[], companyId: string | null): SectionTotals {
  const totals = emptyTotals();
  for (const c of counts) if (companyId === null || c.company_id === companyId) totals[c.section] += c.items;
  return totals;
}

export function sumTotals(totals: SectionTotals): number {
  return SECTIONS.reduce((sum, s) => sum + totals[s], 0);
}

/** What the menu badge shows: items in "To post" and "To review or approve", in every company. */
export function badgeTotal(counts: readonly WorkCount[]): number {
  const totals = sectionTotals(counts, null);
  return BADGE_SECTIONS.reduce((sum, s) => sum + totals[s], 0);
}

export interface CompanyChip {
  id: string;
  name: string;
  isInternal: boolean;
  items: number;
}

/** One chip per company that has items; Thalatha's own books come last. */
export function companyChips(counts: readonly WorkCount[]): CompanyChip[] {
  const byCompany = new Map<string, CompanyChip>();
  for (const c of counts) {
    const chip = byCompany.get(c.company_id) ?? { id: c.company_id, name: c.company_name, isInternal: c.is_internal, items: 0 };
    chip.items += c.items;
    byCompany.set(c.company_id, chip);
  }
  return [...byCompany.values()]
    .filter((c) => c.items > 0)
    .sort((a, b) => Number(a.isInternal) - Number(b.isInternal) || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------------------------------

const TYPE_LABEL: Record<string, TranslationKey> = {
  client_payment: 'work.type.client_payment',
  expense_batch: 'work.type.expense_batch',
  expense: 'work.type.expense_batch',
  fee_charge: 'work.type.fee_charge',
  account_transfer: 'work.type.account_transfer',
  office_income: 'work.type.office_income',
  partner_distribution: 'work.type.partner_distribution',
  opening_balances: 'work.type.opening_balances',
  service_fee_receipt: 'work.type.service_fee_receipt',
  thalatha_expense: 'work.type.thalatha_expense',
  vendor_payment: 'work.type.vendor_payment',
};

/** The readable type. English is the database's own `type_name`; Arabic uses the app's wording when it has it. */
export function typeLabel(row: Pick<WorkRow, 'item_kind' | 'entry_type' | 'type_name'>, lang: Lang, t: (key: TranslationKey) => string): string {
  if (lang !== 'ar') return row.type_name;
  if (row.item_kind === 'site_claim') return t('work.type.site_claim');
  if (row.item_kind === 'quotation') return t('work.type.quotation');
  const key = row.entry_type ? TYPE_LABEL[row.entry_type] : undefined;
  return key ? t(key) : row.type_name;
}

export type WaitUnit = 'minute' | 'hour' | 'day';

/** How long something has waited, as a whole number of the largest fitting unit; `null` for under a minute. */
export function waitedFor(since: string, now: number): { n: number; unit: WaitUnit } | null {
  const started = new Date(since).getTime();
  if (Number.isNaN(started)) return null;
  const minutes = Math.floor(Math.max(0, now - started) / 60_000);
  if (minutes < 1) return null;
  if (minutes < 60) return { n: minutes, unit: 'minute' };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { n: hours, unit: 'hour' };
  return { n: Math.floor(hours / 24), unit: 'day' };
}

/** "2 hours", "3 days" (and the Arabic forms, with Latin digits like the rest of the app). */
export function formatWaited(wait: { n: number; unit: WaitUnit }, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { style: 'unit', unit: wait.unit, unitDisplay: 'long' }).format(wait.n);
}

// ---------------------------------------------------------------------------------------------------------------------
// Where an item opens
// ---------------------------------------------------------------------------------------------------------------------

export interface WorkTarget {
  /** The address to go to; carries `work=...`, which tells the app to bring the person back to the inbox. */
  to: string;
  /** For a person who works in several companies: the company to switch to first. */
  switchTo: string | null;
}

interface BookScreen {
  /** The tab on a company page (staff) */
  tab: string;
  /** The page of the member menu (company users) */
  path: string;
  /** The address parameter the screen uses to open one item (`null` when the screen has just one) */
  param: string | null;
  /** Other parameters the screen needs, in both layouts */
  fixed?: [string, string][];
  /** Parameters that say "the item is still open"; defaults to the item parameter */
  watch?: string[];
}

const ENTRY_SCREENS: Record<string, BookScreen> = {
  client_payment: { tab: 'payments', path: '/payments', param: 'payment' },
  expense_batch: { tab: 'expenses', path: '/expenses', param: 'batch', watch: ['batch', 'edit'] },
  expense: { tab: 'expenses', path: '/expenses', param: 'batch', watch: ['batch', 'edit'] },
  vendor_payment: { tab: 'vendorPayments', path: '/vendor-payments', param: 'payment' },
  account_transfer: { tab: 'transfers', path: '/transfers', param: 'transfer' },
  fee_charge: { tab: 'fees', path: '/fee-charges', param: 'charge' },
  opening_balances: { tab: 'opening', path: '/opening-balances', param: null },
  office_income: { tab: 'office', path: '/office', param: 'entry', fixed: [['office', 'income']] },
  partner_distribution: { tab: 'office', path: '/office', param: 'entry', fixed: [['office', 'distributions']] },
};

const CLAIM_SCREEN: BookScreen = { tab: 'claims', path: '/site-claims', param: 'claim' };
const QUOTATION_SCREEN: BookScreen = { tab: 'quotations', path: '/quotations', param: 'quotation', watch: ['quotation', 'edit'] };

/** Thalatha's own books: one page with tabs. */
const THALATHA_SCREENS: Record<string, { query: [string, string][]; param: string }> = {
  service_fee_receipt: { query: [['tab', 'fees']], param: 'entry' },
  thalatha_expense: { query: [['tab', 'expenses']], param: 'entry' },
  account_transfer: { query: [['tab', 'accounts'], ['view', 'transfers']], param: 'transfer' },
};

/** `work=` says when the item is still open: while any of these address parameters is present, `path` while on the same page, `-` always. */
export const WORK_MARK = 'work';

function address(base: string, query: [string, string][], watch: string): string {
  const params = new URLSearchParams(query);
  params.set(WORK_MARK, watch);
  return `${base}?${params.toString()}`;
}

function itemQuery(screen: BookScreen, id: string, extra: [string, string][] = []): { query: [string, string][]; watch: string } {
  const query: [string, string][] = [...(screen.fixed ?? []), ...extra];
  if (screen.param) query.push([screen.param, id]);
  return { query, watch: screen.param ? (screen.watch ?? [screen.param]).join(',') : '-' };
}

/**
 * The existing screen that handles this item. The screens already know how to open one item from the address,
 * so the inbox builds that address and adds nothing of its own. `null` = no screen for this kind of item (the row still shows).
 */
export function workTarget(row: WorkRow, identity: Identity | null): WorkTarget | null {
  if (!identity || identity.kind === 'error' || identity.kind === 'client') return null;

  if (row.is_internal) {
    if (identity.kind !== 'staff' || !isPlatformAdmin(identity.staff.staff_role)) return null;
    const screen = row.entry_type ? THALATHA_SCREENS[row.entry_type] : undefined;
    if (!screen) return null;
    return { to: address('/thalatha', [...screen.query, [screen.param, row.item_id]], screen.param), switchTo: null };
  }

  let screen: BookScreen | undefined;
  const extra: [string, string][] = [];
  if (row.item_kind === 'site_claim') screen = CLAIM_SCREEN;
  else if (row.item_kind === 'quotation') {
    screen = QUOTATION_SCREEN;
    if (row.action === 'continue') extra.push(['edit', '1']);
  } else screen = row.entry_type ? ENTRY_SCREENS[row.entry_type] : undefined;
  if (!screen) return null;

  if (identity.kind === 'staff') {
    const { query, watch } = itemQuery(screen, row.item_id, extra);
    const base = isPlatformAdmin(identity.staff.staff_role) ? `/companies/${row.company_id}` : `/my-companies/${row.company_id}`;
    return { to: address(base, [['tab', screen.tab], ...query], watch), switchTo: null };
  }

  const membership = identity.memberships.find((m) => m.company_id === row.company_id);
  if (!membership) return null;
  // An engineer corrects a returned claim on the engineer's own page, not on the reviewers' list.
  if (row.item_kind === 'site_claim' && membership.role === 'site_engineer') {
    return { to: address(`/my-claims/${row.item_id}/edit`, [], 'path'), switchTo: row.company_id };
  }
  const { query, watch } = itemQuery(screen, row.item_id, extra);
  return { to: address(screen.path, query, watch), switchTo: row.company_id };
}
