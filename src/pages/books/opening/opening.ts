import type { TranslationKey } from '../../../i18n/en';
import { trimZeros } from '../../../lib/decimal';
import { foldText } from '../../../lib/search';
import { CURRENCIES, type Currency } from '../../../types';
import { WORKFLOW_COLUMNS, type EntryWorkflow } from '../entries/entries';
import { isNegativeText, type BalanceAccount } from '../transfers/transfers';

export const OPENING_KINDS = ['account', 'project', 'partner', 'vendor'] as const;
export type OpeningKind = (typeof OPENING_KINDS)[number];

export const SECTION_TITLE: Record<OpeningKind, TranslationKey> = {
  account: 'opening.section.account',
  project: 'opening.section.project',
  partner: 'opening.section.partner',
  vendor: 'opening.section.vendor',
};

/** One saved line, as `opening_balances_list.lines` gives it (every number already text). */
export interface OpeningLine {
  line_no: number;
  kind: OpeningKind;
  label: string | null;
  currency: Currency;
  amount: string;
  office_amount: string | null;
  rate: string | null;
  base_amount: string;
  confirm_negative: boolean;
  account_id: string | null;
  project_id: string | null;
  partner_id: string | null;
  engagement_id: string | null;
}

export interface OpeningSheet extends EntryWorkflow {
  notes: string | null;
  owner_confirmed_by: string | null;
  owner_confirmed_at: string | null;
  owner_confirmed: boolean;
  cash_total: string;
  funds_total: string;
  capital_total: string;
  equity: string;
  lines: OpeningLine[];
  can_confirm: boolean;
  can_post_now: boolean;
}

export const SHEET_COLUMNS = [
  WORKFLOW_COLUMNS,
  'notes, owner_confirmed_by, owner_confirmed_at, owner_confirmed',
  'cash_total:cash_total::text, funds_total:funds_total::text, capital_total:capital_total::text, equity:equity::text',
  'lines, can_confirm, can_post_now',
].join(', ');

export const lineEntityId = (l: OpeningLine): string | null => l.account_id ?? l.project_id ?? l.partner_id ?? l.engagement_id;

// ---------- What the pickers offer ----------

export interface Choice {
  id: string;
  code: string;
  name: string;
  /** Accounts: the currency the balance is in. */
  currency?: Currency;
  custody?: boolean;
  /** Custody accounts: the engineer who holds them. */
  engineer?: string | null;
  /** Saved on the sheet but no longer active (the database will refuse it until it is removed). */
  inactive?: boolean;
}

export interface VendorSource {
  engagement_id: string;
  vendor_code: string;
  vendor_name: string;
  project_code: string | null;
  vendor_active: boolean;
  is_active: boolean;
}

export const VENDOR_SOURCE_COLUMNS = 'engagement_id, vendor_code, vendor_name, project_code, vendor_active, is_active';

export interface Sources {
  baseCurrency: Currency;
  entities: Record<OpeningKind, Choice[]>;
}

const CASH_ORDER = ['main_cash', 'bank', 'emergency_bank', 'extra', 'custody'];

export function accountChoices(accounts: BalanceAccount[], engineerName: Map<string, string>): Choice[] {
  return accounts
    .filter((a) => a.is_active)
    .sort((a, b) => CASH_ORDER.indexOf(a.kind) - CASH_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name))
    .map((a) => ({
      id: a.account_id,
      code: a.code,
      name: a.name,
      currency: a.currency,
      custody: a.kind === 'custody',
      engineer: a.engineer_user_id ? (engineerName.get(a.engineer_user_id) ?? null) : null,
    }));
}

/** Entities the saved sheet refers to that the pickers no longer offer (switched off since). */
export function withSavedEntities(entities: Record<OpeningKind, Choice[]>, sheet: OpeningSheet | null): Record<OpeningKind, Choice[]> {
  if (!sheet) return entities;
  const result: Record<OpeningKind, Choice[]> = { account: [...entities.account], project: [...entities.project], partner: [...entities.partner], vendor: [...entities.vendor] };
  for (const l of sheet.lines) {
    const id = lineEntityId(l);
    if (!id || result[l.kind].some((c) => c.id === id)) continue;
    result[l.kind].push({ id, code: l.label ?? '', name: l.label ?? '', inactive: true, currency: l.kind === 'account' ? l.currency : undefined });
  }
  return result;
}

// ---------- The rows the person fills in ----------

export interface OpeningRow {
  key: string;
  entityId: string;
  currency: Currency | '';
  /** Balance, funds held, capital, or (vendors) what is still to be charged to the client. */
  amount: string;
  /** Vendors only: what is still to be paid to the vendor. */
  office: string;
  rate: string;
  confirmNegative: boolean;
}

export interface OpeningDraft {
  date: string;
  notes: string;
  account: OpeningRow[];
  project: OpeningRow[];
  partner: OpeningRow[];
  vendor: OpeningRow[];
}

let rowSeq = 0;
export const newRowKey = () => `row-${++rowSeq}`;

export function blankRow(entityId = '', currency: Currency | '' = ''): OpeningRow {
  return { key: newRowKey(), entityId, currency, amount: '', office: '', rate: '', confirmNegative: false };
}

const showRate = (rate: string | null, currency: Currency, base: Currency) => (currency !== base && rate ? rate : '');

function savedRow(l: OpeningLine, base: Currency): OpeningRow {
  return {
    key: newRowKey(),
    entityId: lineEntityId(l) ?? '',
    currency: l.currency,
    // The stored digits come back with their trailing zeros ("100000.000"); trimming them is text-only.
    amount: trimZeros(l.amount),
    office: l.office_amount === null ? '' : trimZeros(l.office_amount),
    rate: trimZeros(showRate(l.rate, l.currency, base)),
    confirmNegative: l.confirm_negative,
  };
}

/** One row per active entity (blank = left out), with the saved lines filled in; extra currencies get their own rows. */
function rowsFor(kind: OpeningKind, sources: Sources, saved: OpeningLine[]): OpeningRow[] {
  const base = sources.baseCurrency;
  const mine = saved.filter((l) => l.kind === kind);
  const rows: OpeningRow[] = [];
  const used = new Set<OpeningLine>();
  for (const choice of sources.entities[kind]) {
    const own = mine.filter((l) => lineEntityId(l) === choice.id);
    own.forEach((l) => used.add(l));
    if (own.length === 0) rows.push(blankRow(choice.id, kind === 'account' ? (choice.currency ?? base) : base));
    else own.forEach((l) => rows.push(savedRow(l, base)));
  }
  mine.filter((l) => !used.has(l)).forEach((l) => rows.push(savedRow(l, base)));
  return rows;
}

export function initialDraft(sources: Sources, sheet: OpeningSheet | null): OpeningDraft {
  const lines = sheet?.lines ?? [];
  return {
    date: sheet?.entry_date ?? '',
    notes: sheet?.notes ?? '',
    account: rowsFor('account', sources, lines),
    project: rowsFor('project', sources, lines),
    partner: rowsFor('partner', sources, lines),
    vendor: rowsFor('vendor', sources, lines),
  };
}

// ---------- Typed text to what the database receives ----------

const NUMBER = /^-?(\d+\.?\d*|\.\d+)$/;
export const isNumberText = (value: string) => NUMBER.test(value);

/**
 * Arabic digits and separators become plain digits and "(1,000)" reads as -1000; the result stays text.
 * A comma is removed only as a thousands separator (groups of exactly three digits). Anything else, such as
 * "12,5", is left as typed so the database refuses it instead of silently reading it as 125.
 */
export function cleanNumber(value: string): string {
  const raw = value.trim();
  if (!raw) return '';
  const bracketed = /^\(.*\)$/.test(raw);
  const latin = (bracketed ? raw.slice(1, -1) : raw)
    .replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',')
    .replace(/\s/g, '')
    .replace(/^\+/, '');
  const [whole, ...fraction] = (latin.startsWith('-') ? latin.slice(1) : latin).split('.');
  const commasOk = !whole.includes(',') || /^\d{1,3}(,\d{3})+$/.test(whole);
  if (!commasOk || fraction.length > 1 || fraction.some((f) => f.includes(','))) return raw;
  const text = latin.replace(/,/g, '');
  return bracketed && !text.startsWith('-') ? `-${text}` : text;
}

const hasText = (value: string) => value.trim() !== '';

export function rowIsFilled(kind: OpeningKind, row: OpeningRow): boolean {
  return kind === 'vendor' ? hasText(row.amount) || hasText(row.office) : hasText(row.amount);
}

export interface BuiltLines {
  /** The `p_lines` list. */
  lines: Record<string, unknown>[];
  /** keys[i] is the row behind line number i + 1, so the database's "Line N" can be found again. */
  keys: string[];
}

interface Meta {
  base: Currency;
  accountCurrency: Map<string, Currency>;
  accountIsCustody: Map<string, boolean>;
}

export function metaFor(sources: Sources): Meta {
  return {
    base: sources.baseCurrency,
    accountCurrency: new Map(sources.entities.account.map((c) => [c.id, c.currency ?? sources.baseCurrency])),
    accountIsCustody: new Map(sources.entities.account.map((c) => [c.id, c.custody === true])),
  };
}

export function rowCurrency(kind: OpeningKind, row: OpeningRow, meta: Meta): Currency {
  if (kind === 'account') return meta.accountCurrency.get(row.entityId) ?? meta.base;
  if (kind === 'partner') return meta.base;
  return row.currency || meta.base;
}

/** Whether the "negative balance is correct" tick should be offered for this row. */
export function rowNeedsNegativeTick(kind: OpeningKind, row: OpeningRow, meta: Meta): boolean {
  if (kind !== 'account' && kind !== 'project') return false;
  if (kind === 'account' && meta.accountIsCustody.get(row.entityId)) return false;
  return isNegativeText(cleanNumber(row.amount));
}

export function buildLines(draft: OpeningDraft, meta: Meta): BuiltLines {
  const lines: Record<string, unknown>[] = [];
  const keys: string[] = [];
  const push = (key: string, line: Record<string, unknown>) => {
    lines.push(line);
    keys.push(key);
  };
  const rateFor = (kind: OpeningKind, row: OpeningRow) => {
    const currency = rowCurrency(kind, row, meta);
    const rate = cleanNumber(row.rate);
    return currency !== meta.base && rate ? rate : null;
  };
  for (const row of draft.account) {
    if (!rowIsFilled('account', row)) continue;
    push(row.key, { kind: 'account', account_id: row.entityId, amount: cleanNumber(row.amount), rate: rateFor('account', row), confirm_negative: rowNeedsNegativeTick('account', row, meta) && row.confirmNegative });
  }
  for (const row of draft.project) {
    if (!rowIsFilled('project', row)) continue;
    push(row.key, { kind: 'project', project_id: row.entityId, currency: rowCurrency('project', row, meta), amount: cleanNumber(row.amount), rate: rateFor('project', row), confirm_negative: rowNeedsNegativeTick('project', row, meta) && row.confirmNegative });
  }
  for (const row of draft.partner) {
    if (!rowIsFilled('partner', row)) continue;
    push(row.key, { kind: 'partner', partner_id: row.entityId, amount: cleanNumber(row.amount) });
  }
  for (const row of draft.vendor) {
    if (!rowIsFilled('vendor', row)) continue;
    // One side left blank while the other is filled means zero on that side.
    push(row.key, {
      kind: 'vendor',
      engagement_id: row.entityId,
      currency: rowCurrency('vendor', row, meta),
      amount: cleanNumber(row.amount) || '0',
      office_amount: cleanNumber(row.office) || '0',
    });
  }
  return { lines, keys };
}

// ---------- Pasting rows copied from a spreadsheet ----------

export function splitPasted(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((line) => line.split('\t').map((cell) => cell.trim()))
    .filter((cells) => cells.some((c) => c !== ''));
}

type Match = { ok: true; choice: Choice } | { ok: false; reason: 'notFound' | 'ambiguous' };

/** Exact match (ignoring case, accents and extra spaces) on the code or the name; a clash is never guessed. */
export function matchChoice(kind: OpeningKind, choices: Choice[], text: string): Match {
  const wanted = foldText(text).replace(/\s+/g, ' ');
  if (!wanted) return { ok: false, reason: 'notFound' };
  const same = (value: string) => foldText(value).replace(/\s+/g, ' ') === wanted;
  const hits = choices.filter((c) => !c.inactive && (same(c.code) || (kind !== 'vendor' && same(c.name))));
  if (hits.length === 1) return { ok: true, choice: hits[0] };
  return { ok: false, reason: hits.length > 1 ? 'ambiguous' : 'notFound' };
}

export interface PasteProblem {
  line: number;
  text: string;
  reason: 'notFound' | 'ambiguous' | 'currency';
}

export interface PasteResult {
  rows: OpeningRow[];
  added: number;
  problems: PasteProblem[];
}

export function parseCurrency(text: string, fallback: Currency): Currency | null {
  const code = text.trim().toUpperCase();
  if (!code) return fallback;
  return (CURRENCIES as readonly string[]).includes(code) ? (code as Currency) : null;
}

/**
 * Fills the rows of one section from pasted text. The columns follow the screen:
 * account: name or code, balance, rate · project: code, currency, funds held, rate
 * partner: name, capital · vendor: vendor code, currency, to charge the client, to pay the vendor.
 */
export function applyPaste(kind: OpeningKind, rows: OpeningRow[], sources: Sources, text: string): PasteResult {
  const base = sources.baseCurrency;
  const choices = sources.entities[kind];
  const hasCurrency = kind === 'project' || kind === 'vendor';
  const amountAt = hasCurrency ? 2 : 1;
  const parsed = splitPasted(text);
  // A first line whose amount cell is not a number is a header.
  const first = parsed[0];
  const skipFirst = !!first && hasText(first[amountAt] ?? '') && !isNumberText(cleanNumber(first[amountAt] ?? '')) && matchChoice(kind, choices, first[0] ?? '').ok === false;
  const body = skipFirst ? parsed.slice(1) : parsed;

  let next = [...rows];
  const touched = new Set<string>();
  const problems: PasteProblem[] = [];
  let added = 0;

  body.forEach((cells, index) => {
    const line = index + 1 + (skipFirst ? 1 : 0);
    const match = matchChoice(kind, choices, cells[0] ?? '');
    if (!match.ok) return void problems.push({ line, text: cells[0] ?? '', reason: match.reason });
    const choice = match.choice;
    const currency = hasCurrency ? parseCurrency(cells[1] ?? '', base) : kind === 'account' ? (choice.currency ?? base) : base;
    if (!currency) return void problems.push({ line, text: cells[1] ?? '', reason: 'currency' });

    const values: Partial<OpeningRow> = { amount: cleanNumber(cells[amountAt] ?? ''), currency, confirmNegative: false };
    if (kind === 'vendor') values.office = cleanNumber(cells[3] ?? '');
    if (kind === 'account' || kind === 'project') values.rate = cleanNumber(cells[amountAt + 1] ?? '');

    const mine = next.filter((r) => r.entityId === choice.id && !touched.has(r.key));
    // Accounts and partners have one row each; projects and vendors one per currency.
    let target = hasCurrency ? mine.find((r) => r.currency === currency) : mine[0];
    if (!target && hasCurrency) target = mine.find((r) => !rowIsFilled(kind, r) && !hasText(r.rate));
    if (target) {
      const key = target.key;
      next = next.map((r) => (r.key === key ? { ...r, ...values, office: values.office ?? r.office } : r));
      touched.add(key);
    } else {
      const row = { ...blankRow(choice.id, currency), ...values } as OpeningRow;
      next.push(row);
      touched.add(row.key);
    }
    added += 1;
  });
  return { rows: next, added, problems };
}
