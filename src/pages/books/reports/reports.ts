import type { TranslationKey } from '../../../i18n/en';
import type { Currency } from '../../../types';
import type { CashKind } from '../books';

export const REPORT_VIEWS = ['siteSheet', 'moneyProof', 'allExpenses', 'cash', 'fees', 'vendorBalances'] as const;
export type ReportView = (typeof REPORT_VIEWS)[number];

export type ExportReport = 'all_expenses' | 'site_sheet' | 'money_proof' | 'cash' | 'account_statement' | 'fees' | 'vendor_balances';
export type ExportParams = Partial<Record<'basis' | 'project' | 'category' | 'item' | 'from' | 'to' | 'account' | 'vendor', string | null>>;

export const isNotFound = (error: { message?: string } | null) => /^not found\.?$/i.test(error?.message?.trim() ?? '');

export interface SiteRow {
  project_id: string;
  project_code: string;
  project_name: string;
  client_name: string | null;
  fee_method: string;
  is_active: boolean;
  income: string;
  expenses: string;
  fee: string;
  fee_direct: string;
  remaining: string;
  funds_held: string;
  difference: string;
  fixed_fee_total: string | null;
  fixed_fee_currency: Currency | null;
  completion_percent: string | null;
  fixed_fee_charged: string | null;
  fixed_fee_remaining: string | null;
}

export const SITE_COLUMNS = [
  'project_id, project_code, project_name, client_name, fee_method, is_active',
  'income:income::text, expenses:expenses::text, fee:fee::text, fee_direct:fee_direct::text',
  'remaining:remaining::text, funds_held:funds_held::text, difference:difference::text',
  'fixed_fee_total:fixed_fee_total::text, fixed_fee_currency, completion_percent:completion_percent::text',
  'fixed_fee_charged:fixed_fee_charged::text, fixed_fee_remaining:fixed_fee_remaining::text',
].join(', ');

export interface ProofRow {
  sort_no: number;
  section: string;
  item_key: string;
  item_label: string;
  amount: string;
}

export const PROOF_COLUMNS = 'sort_no, section, item_key, item_label, amount:amount::text';

export const PROOF_LABEL: Record<string, TranslationKey> = {
  cash_total: 'reports.proof.cashTotal',
  funds_total: 'reports.proof.fundsTotal',
  equity_total: 'reports.proof.equityTotal',
  capital: 'reports.proof.capital',
  profit_to_date: 'reports.proof.profit',
  distributions: 'reports.proof.distributions',
  other_equity: 'reports.proof.other',
  clients_plus_equity: 'reports.proof.clientsPlusEquity',
  difference: 'reports.proof.difference',
};

export const EXPENSE_BASES = ['client', 'office', 'office_expenses'] as const;
export type ExpenseBasis = (typeof EXPENSE_BASES)[number];

export const BASIS_LABEL: Record<ExpenseBasis, TranslationKey> = {
  client: 'reports.basis.client',
  office: 'reports.basis.office',
  office_expenses: 'reports.basis.officeExpenses',
};

export const EXPENSE_GROUPS = ['category', 'item', 'project', 'source'] as const;
export type ExpenseGroup = (typeof EXPENSE_GROUPS)[number];

export const GROUP_LABEL: Record<ExpenseGroup, TranslationKey> = {
  category: 'reports.group.category',
  item: 'reports.group.item',
  project: 'reports.group.project',
  source: 'reports.group.source',
};

export const SOURCE_LABEL: Record<string, TranslationKey> = {
  multiple_entry: 'reports.source.entry',
  site_claim: 'reports.source.claim',
  vendor_payment: 'reports.source.vendorPayment',
};

export interface ExpenseLineRow {
  source: string;
  entry_id: string;
  line_no: number;
  line_date: string | null;
  project_id: string | null;
  project_code: string | null;
  project_name: string | null;
  category: string | null;
  category_name: string | null;
  item_code: number | null;
  item_name: string | null;
  engagement_id: string | null;
  vendor_code: string | null;
  vendor_name: string | null;
  account_id: string | null;
  account_name: string | null;
  description: string | null;
  currency: Currency;
  amount: string;
  base_amount: string;
  is_return: boolean;
  receipt_link: string | null;
}

export const EXPENSE_LINE_COLUMNS = [
  'source, entry_id, line_no, line_date, project_id, project_code, project_name, category, category_name, item_code, item_name',
  'engagement_id, vendor_code, vendor_name, account_id, account_name, description, currency',
  'amount:amount::text, base_amount:base_amount::text, is_return, receipt_link',
].join(', ');

export interface ExpenseTotalRow {
  group_key: string | null;
  group_label: string | null;
  line_count: number;
  base_total: string;
}

export const EXPENSE_TOTAL_COLUMNS = 'group_key, group_label, line_count, base_total:base_total::text';

export interface CashRow {
  account_id: string;
  code: string;
  name: string;
  kind: CashKind;
  currency: Currency;
  is_active: boolean;
  engineer_user_id: string | null;
  engineer_name: string | null;
  balance: string;
  base_balance: string;
  custody_position: string | null;
}

export const CASH_REPORT_COLUMNS =
  'account_id, code, name, kind, currency, is_active, engineer_user_id, engineer_name, balance:balance::text, base_balance:base_balance::text, custody_position';

export const CASH_GROUP_LABEL: Record<CashKind, TranslationKey> = {
  bank: 'reports.cash.group.bank',
  main_cash: 'reports.cash.group.main_cash',
  emergency_bank: 'reports.cash.group.emergency_bank',
  extra: 'reports.cash.group.extra',
  custody: 'reports.cash.group.custody',
};

export const CUSTODY_LABEL: Record<string, TranslationKey> = {
  engineer_holds: 'reports.custody.engineerHolds',
  company_owes_engineer: 'reports.custody.companyOwes',
  settled: 'reports.custody.settled',
};

export interface StatementLine {
  row_no: number;
  kind: string;
  journal_date: string | null;
  entry_id: string | null;
  entry_type: string | null;
  description: string | null;
  memo: string | null;
  debit: string | null;
  credit: string | null;
  balance: string;
  currency: Currency;
}

export const STATEMENT_LINE_COLUMNS =
  'row_no, kind, journal_date, entry_id, entry_type, description, memo, debit:debit::text, credit:credit::text, balance:balance::text, currency';

export interface FeeRow {
  event_date: string | null;
  entry_id: string;
  project_id: string;
  project_code: string;
  project_name: string;
  client_name: string | null;
  kind: string;
  basis_amount: string | null;
  fee_rate: string | null;
  fee_amount: string;
  currency: Currency;
  fee_base_amount: string;
  milestone_percent: string | null;
}

export const FEE_COLUMNS = [
  'event_date, entry_id, project_id, project_code, project_name, client_name, kind',
  'basis_amount:basis_amount::text, fee_rate:fee_rate::text, fee_amount:fee_amount::text, currency',
  'fee_base_amount:fee_base_amount::text, milestone_percent:milestone_percent::text',
].join(', ');

export const FEE_KIND_LABEL: Record<string, TranslationKey> = {
  percent_on_payment: 'reports.feeKind.percent',
  fixed_deducted: 'reports.feeKind.fixedDeducted',
  fixed_direct: 'reports.feeKind.fixedDirect',
};

export interface ProjectChoice {
  id: string;
  code: string;
  name: string;
}

export const thClass = 'whitespace-nowrap px-4 py-3 text-start text-xs font-semibold uppercase tracking-wide text-ink-500';
export const thEnd = 'whitespace-nowrap px-4 py-3 text-end text-xs font-semibold uppercase tracking-wide text-ink-500';
export const tdClass = 'px-4 py-3 align-top text-sm text-ink-700';
export const tdEnd = 'px-4 py-3 align-top text-end text-sm';
