import type { TranslationKey } from '../../i18n/en';
import type { Currency } from '../../types';
import type { BooksAccess } from '../books/books';
import { WORKFLOW_COLUMNS, type EntryWorkflow } from '../books/entries/entries';

export const THALATHA_TABS = ['dashboard', 'fees', 'expenses', 'portfolio', 'accounts', 'categories'] as const;
export type ThalathaTab = (typeof THALATHA_TABS)[number];
export const isThalathaTab = (v: string | null): v is ThalathaTab => !!v && (THALATHA_TABS as readonly string[]).includes(v);

export const TAB_LABEL: Record<ThalathaTab, TranslationKey> = {
  dashboard: 'thalatha.tab.dashboard',
  fees: 'thalatha.tab.fees',
  expenses: 'thalatha.tab.expenses',
  portfolio: 'thalatha.tab.portfolio',
  accounts: 'thalatha.tab.accounts',
  categories: 'thalatha.tab.categories',
};

export const BASE: Currency = 'EGP';

// The existing account, transfer and statement screens work on any company id; Thalatha's books are always EGP.
export function thalathaAccess(companyId: string): BooksAccess {
  return {
    companyId,
    selfService: false,
    canManageSetup: true,
    canManageClients: false,
    canRecord: true,
    canPost: true,
    canManageVendors: false,
    canEditQuotations: false,
    canCloseMonth: true,
    canReopenMonth: false,
    canExport: false,
    currency: BASE,
  };
}

export interface ServiceFeeReceipt extends EntryWorkflow {
  client_company_id: string;
  client_company_code: string;
  client_company_name: string;
  account_id: string;
  account_code: string;
  account_name: string;
  currency: Currency;
  amount: string;
  rate: string;
  base_amount: string;
  months: string[] | null;
  confirm_duplicate_month: boolean;
  notes: string | null;
  receipt_link: string | null;
}

export const SERVICE_FEE_COLUMNS = [
  WORKFLOW_COLUMNS,
  'client_company_id, client_company_code, client_company_name, account_id, account_code, account_name, currency',
  'amount:amount::text, rate:rate::text, base_amount:base_amount::text, months, confirm_duplicate_month, notes, receipt_link',
].join(', ');

export interface ThalathaExpense extends EntryWorkflow {
  category_code: string;
  category_name: string;
  category_name_ar: string | null;
  account_id: string;
  account_code: string;
  account_name: string;
  currency: Currency;
  amount: string;
  rate: string;
  base_amount: string;
  description: string;
  notes: string | null;
  receipt_link: string | null;
}

export const EXPENSE_COLUMNS = [
  WORKFLOW_COLUMNS,
  'category_code, category_name, category_name_ar, account_id, account_code, account_name, currency',
  'amount:amount::text, rate:rate::text, base_amount:base_amount::text, description, notes, receipt_link',
].join(', ');

export interface ExpenseCategory {
  code: string;
  name_en: string;
  name_ar: string | null;
  sort_no: number;
  is_active: boolean;
}

export const CATEGORY_COLUMNS = 'code, name_en, name_ar, sort_no, is_active';

export const categoryName = (lang: string, en: string | null | undefined, ar: string | null | undefined) =>
  (lang === 'ar' && ar ? ar : en) || ar || '';

export interface ClientCompany {
  id: string;
  code: string;
  name: string;
}

/** Text-only month arithmetic on "YYYY-MM". */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map((p) => parseInt(p, 10));
  const index = y * 12 + (m - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map((p) => parseInt(p, 10));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(days).padStart(2, '0')}`;
}

export const monthList = (start: string, count: number) => Array.from({ length: count }, (_, i) => shiftMonth(start, i));

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function monthsLabel(months: string[] | null | undefined, to: string): string {
  const list = [...(months ?? [])].sort();
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  const contiguous = list.every((m, i) => i === 0 || shiftMonth(list[i - 1], 1) === m);
  return contiguous ? `${list[0]} ${to} ${list[list.length - 1]}` : list.join(', ');
}
