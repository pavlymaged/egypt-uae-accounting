import type { TranslationKey } from '../../../i18n/en';
import type { Currency } from '../../../types';
import { WORKFLOW_COLUMNS, type EntryWorkflow } from '../entries/entries';

export const OFFICE_VIEWS = ['safe', 'income', 'partners', 'distributions'] as const;
export type OfficeView = (typeof OFFICE_VIEWS)[number];

export const INCOME_TYPE_LABEL: Record<string, TranslationKey> = {
  commission: 'office.type.commission',
  design_fee: 'office.type.design_fee',
  exchange_differences: 'office.type.exchange_differences',
  cash_back: 'office.type.cash_back',
  assets_selling: 'office.type.assets_selling',
  from_old_system: 'office.type.from_old_system',
  capital: 'office.type.capital',
};

export const INCOME_TYPE_ORDER = ['commission', 'design_fee', 'exchange_differences', 'cash_back', 'assets_selling', 'from_old_system', 'capital'];

export interface IncomeType {
  code: string;
  name_en: string;
}

export interface OfficeEntry extends EntryWorkflow {
  income_type?: string;
  income_type_name?: string;
  partner_id: string | null;
  partner_name: string | null;
  account_id: string;
  account_code: string;
  account_name: string;
  currency: Currency;
  amount: string;
  rate: string;
  base_amount: string;
  notes: string | null;
  receipt_link: string | null;
}

const ENTRY_TAIL = 'partner_id, partner_name, account_id, account_code, account_name, currency, amount:amount::text, rate:rate::text, base_amount:base_amount::text, notes, receipt_link';

export type OfficeEntryMode = 'income' | 'distribution';

export const ENTRY_SOURCE: Record<OfficeEntryMode, { view: string; columns: string }> = {
  income: { view: 'office_incomes_list', columns: `${WORKFLOW_COLUMNS}, income_type, income_type_name, ${ENTRY_TAIL}` },
  distribution: { view: 'partner_distributions_list', columns: `${WORKFLOW_COLUMNS}, ${ENTRY_TAIL}` },
};

export interface PartnerBalance {
  partner_id: string;
  code: string;
  name: string;
  is_active: boolean;
  capital_in: string;
  distributions_out: string;
}

export const PARTNER_BALANCE_COLUMNS = 'partner_id, code, name, is_active, capital_in:capital_in::text, distributions_out:distributions_out::text';

export interface Partner {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_active: boolean;
}

export const PARTNER_COLUMNS = 'id, code, name, phone, email, notes, is_active';

export interface SafeRow {
  sort_no: number;
  section: string;
  item_key: string;
  item_label: string;
  amount: string;
}

export const SAFE_COLUMNS = 'sort_no, section, item_key, item_label, amount:amount::text';

export const SAFE_LABEL: Record<string, TranslationKey> = {
  management_fees: 'office.safe.management_fees',
  collected_commission: 'office.safe.collected_commission',
  exchange_differences: 'office.safe.exchange_differences',
  income_total: 'office.safe.income_total',
  absorbed: 'office.safe.absorbed',
  cost_total: 'office.safe.cost_total',
  profit: 'office.safe.profit',
  distribution_total: 'office.safe.distribution_total',
  net: 'office.safe.net',
};

export interface StatementRow {
  entry_id: string;
  entry_date: string;
  kind: string;
  amount: string;
  currency: Currency;
  base_amount: string;
  notes: string | null;
}

export const STATEMENT_COLUMNS = 'entry_id, entry_date, kind, amount:amount::text, currency, base_amount:base_amount::text, notes';

export interface OfficePreviewRow {
  error: string | null;
  currency: Currency | null;
  rate: string | null;
  base_amount: string | null;
  account_balance: string | null;
}

export const OFFICE_PREVIEW_COLUMNS = 'error, currency, rate:rate::text, base_amount:base_amount::text, account_balance:account_balance::text';

export const safeWebLink = (link: string | null) => (link && /^https?:\/\//i.test(link) ? link : null);
