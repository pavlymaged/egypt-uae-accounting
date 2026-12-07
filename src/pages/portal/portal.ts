import { useCallback, useEffect, useState } from 'react';
import { toUnits, trimZeros } from '../../lib/decimal';
import { supabase } from '../../lib/supabase';
import type { Currency } from '../../types';

/*
 * The client portal reads ONLY the portal_* functions. Nothing here touches a table or a view.
 * The functions return numbers; every amount is turned into text right here, before anything else uses it.
 */

export const STATEMENT_KINDS = ['opening_balance', 'payment_received', 'management_fee', 'expense', 'vendor_payment'] as const;
export type StatementKind = (typeof STATEMENT_KINDS)[number];

export interface FixedFee {
  total: string;
  currency: Currency;
  percent: string;
  charged: string;
}

export interface PortalProject {
  id: string;
  code: string;
  name: string;
  active: boolean;
  openingFunds: string;
  paid: string;
  spent: string;
  fee: string;
  left: string;
  fixedFee: FixedFee | null;
}

export interface StatementRow {
  rowNo: number;
  projectId: string;
  date: string;
  kind: StatementKind | null;
  description: string;
  category: string | null;
  item: string | null;
  vendor: string | null;
  currency: Currency;
  amount: string;
  effect: string;
  balance: string;
  receiptLink: string | null;
}

export interface PortalQuotation {
  id: string;
  reference: string;
  vendorCode: string;
  vendorName: string;
  trade: string;
  date: string;
  currency: Currency;
  total: string;
}

export interface QuotationLine {
  lineNo: number;
  description: string;
  qty: string;
  unit: string;
  unitPrice: string;
  total: string;
}

export interface PortalVendor {
  id: string;
  code: string;
  name: string;
  trade: string;
  currency: Currency;
  quoted: string;
  paid: string;
  left: string;
}

type Raw = Record<string, unknown>;

/** A number from the database as text, without losing digits and without exponent notation. */
export function numText(value: unknown): string {
  if (typeof value === 'string') return value.trim() === '' ? '0' : value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) {
    const text = String(value);
    return /e/i.test(text) ? trimZeros(value.toFixed(8)) : text;
  }
  return '0';
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value);
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function parseProject(r: Raw): PortalProject {
  const fixed = r.fixed_fee_total !== null && r.fixed_fee_total !== undefined;
  return {
    id: text(r.project_id),
    code: text(r.project_code),
    name: text(r.project_name),
    active: r.is_active !== false,
    openingFunds: numText(r.opening_funds),
    paid: numText(r.payments_received),
    spent: numText(r.expenses),
    fee: numText(r.management_fee),
    left: numText(r.remaining),
    fixedFee: fixed
      ? {
          total: numText(r.fixed_fee_total),
          currency: text(r.fixed_fee_currency) as Currency,
          percent: numText(r.completion_percent),
          charged: numText(r.fixed_fee_charged),
        }
      : null,
  };
}

function parseStatementRow(r: Raw): StatementRow {
  const kind = (STATEMENT_KINDS as readonly string[]).includes(text(r.kind)) ? (text(r.kind) as StatementKind) : null;
  return {
    rowNo: Number(r.row_no),
    projectId: text(r.project_id),
    date: text(r.entry_date),
    kind,
    description: text(r.description),
    category: textOrNull(r.category_name),
    item: textOrNull(r.item_name),
    vendor: textOrNull(r.vendor_name),
    currency: text(r.currency) as Currency,
    amount: numText(r.amount),
    effect: numText(r.effect),
    balance: numText(r.balance),
    receiptLink: textOrNull(r.receipt_link),
  };
}

function parseQuotation(r: Raw): PortalQuotation {
  return {
    id: text(r.quotation_id),
    reference: text(r.reference),
    vendorCode: text(r.vendor_code),
    vendorName: text(r.vendor_name),
    trade: text(r.profession_name),
    date: text(r.quotation_date),
    currency: text(r.currency) as Currency,
    total: numText(r.client_total),
  };
}

function parseLine(r: Raw): QuotationLine {
  return {
    lineNo: Number(r.line_no),
    description: text(r.description),
    qty: numText(r.qty),
    unit: text(r.unit),
    unitPrice: numText(r.client_unit),
    total: numText(r.client_total),
  };
}

function parseVendor(r: Raw): PortalVendor {
  return {
    id: `${text(r.engagement_id)}-${text(r.currency)}`,
    code: text(r.vendor_code),
    name: text(r.vendor_name),
    trade: text(r.profession_name),
    currency: text(r.currency) as Currency,
    quoted: numText(r.quoted),
    paid: numText(r.paid),
    left: numText(r.balance),
  };
}

export type PortalResult<T> = { status: 'ok'; rows: T[] } | { status: 'unavailable' } | { status: 'failed' };

async function call<T>(fn: string, args: Raw | undefined, parse: (row: Raw) => T): Promise<PortalResult<T>> {
  const { data, error } = await supabase.rpc(fn, args);
  // "Not found" means he may not see it: the screen says "Not available" and nothing else.
  if (error) return /not found/i.test(error.message ?? '') ? { status: 'unavailable' } : { status: 'failed' };
  if (!Array.isArray(data)) return { status: 'failed' };
  try {
    return { status: 'ok', rows: data.map((row) => parse(row as Raw)) };
  } catch {
    return { status: 'failed' };
  }
}

export const loadProjects = () => call('portal_projects', undefined, parseProject);
export const loadStatement = (projectId: string) => call('portal_statement', { p_project: projectId }, parseStatementRow);
export const loadQuotations = (projectId: string) => call('portal_quotations', { p_project: projectId }, parseQuotation);
export const loadQuotationLines = (quotationId: string) => call('portal_quotation_lines', { p_quotation: quotationId }, parseLine);
export const loadVendors = (projectId: string) => call('portal_vendors', { p_project: projectId }, parseVendor);

export type QueryState<T> = { status: 'loading' } | PortalResult<T>;

/** Runs one portal call when the screen opens (and again when `load` changes or the person presses "Try again"). */
export function usePortalQuery<T>(load: () => Promise<PortalResult<T>>): { state: QueryState<T>; retry: () => void } {
  const [state, setState] = useState<QueryState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    void load().then((result) => {
      if (!cancelled) setState(result);
    });
    return () => {
      cancelled = true;
    };
  }, [load, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { state, retry };
}

const ZERO = BigInt(0);

/** True when the text is a number equal to zero. */
export function isZero(value: string): boolean {
  const units = toUnits(value, 8);
  return units !== null && units === ZERO;
}

/** True when the text is a number below zero. */
export function isNegative(value: string): boolean {
  const units = toUnits(value, 8);
  return units !== null && units < ZERO;
}

/**
 * How much of a quotation is paid, as a whole-or-two-decimal percentage for the progress bar only.
 * Exact decimal arithmetic; 0 when nothing is quoted or paid, never more than 100.
 */
export function paidShare(paid: string, quoted: string): number {
  const p = toUnits(paid, 8);
  const q = toUnits(quoted, 8);
  if (p === null || q === null || q <= ZERO || p <= ZERO) return 0;
  if (p >= q) return 100;
  return Number((p * BigInt(10000)) / q) / 100;
}

/** A receipt link opens only when it is a web address. */
export function safeLink(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}
