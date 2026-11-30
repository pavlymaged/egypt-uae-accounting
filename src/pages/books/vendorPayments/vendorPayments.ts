import type { BadgeTone } from '../../../components/ui/Feedback';
import type { TranslationKey } from '../../../i18n/en';
import type { Currency } from '../../../types';
import { WORKFLOW_COLUMNS, type EntryWorkflow } from '../entries/entries';

export const PAYMENT_KINDS = ['payment', 'commission', 'absorbed'] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

export const KIND_LABEL: Record<PaymentKind, TranslationKey> = {
  payment: 'vendorPayments.kind.payment',
  commission: 'vendorPayments.kind.commission',
  absorbed: 'vendorPayments.kind.absorbed',
};

export const KIND_TONE: Record<PaymentKind, BadgeTone> = {
  payment: 'brand',
  commission: 'gold',
  absorbed: 'warning',
};

export const isPaymentKind = (v: string | null | undefined): v is PaymentKind => (PAYMENT_KINDS as readonly string[]).includes(v ?? '');

export interface VendorPayment extends EntryWorkflow {
  engagement_id: string;
  vendor_code: string;
  vendor_name: string;
  project_id: string;
  project_code: string;
  project_name: string;
  kind: string;
  is_refund: boolean;
  account_id: string | null;
  account_code: string | null;
  account_name: string | null;
  currency: Currency;
  client_amount: string;
  office_amount: string;
  commission: string;
  rate: string | null;
  client_base: string | null;
  office_base: string | null;
  confirm_no_quotation: boolean;
  confirm_overpay_vendor: boolean;
  confirm_overpay_client: boolean;
  confirm_duplicate: boolean;
  notes: string | null;
  receipt_link: string | null;
}

export const VENDOR_PAYMENT_COLUMNS = [
  WORKFLOW_COLUMNS,
  'engagement_id, vendor_code, vendor_name, project_id, project_code, project_name, kind, is_refund',
  'account_id, account_code, account_name, currency',
  'client_amount:client_amount::text, office_amount:office_amount::text, commission:commission::text',
  'rate:rate::text, client_base:client_base::text, office_base:office_base::text',
  'confirm_no_quotation, confirm_overpay_vendor, confirm_overpay_client, confirm_duplicate, notes, receipt_link',
].join(', ');

export interface VendorBalance {
  engagement_id: string;
  vendor_code: string;
  vendor_name: string;
  project_id: string;
  project_code: string;
  project_name: string;
  profession: number;
  profession_name: string | null;
  currency: Currency;
  client_quoted: string;
  office_quoted: string;
  client_paid: string;
  office_paid: string;
  client_balance: string;
  vendor_balance: string;
  total_commission: string;
  collected_commission: string;
  no_approved_quotation: boolean;
}

export const VENDOR_BALANCE_COLUMNS = [
  'engagement_id, vendor_code, vendor_name, project_id, project_code, project_name, profession, profession_name, currency',
  'client_quoted:client_quoted::text, office_quoted:office_quoted::text, client_paid:client_paid::text, office_paid:office_paid::text',
  'client_balance:client_balance::text, vendor_balance:vendor_balance::text',
  'total_commission:total_commission::text, collected_commission:collected_commission::text, no_approved_quotation',
].join(', ');

export interface VendorPaymentPreviewRow {
  error: string | null;
  kind: string | null;
  currency: Currency | null;
  rate: string | null;
  client_base: string | null;
  office_base: string | null;
  has_quotation: boolean | null;
  client_quoted: string | null;
  office_quoted: string | null;
  client_paid: string | null;
  office_paid: string | null;
  client_balance: string | null;
  vendor_balance: string | null;
  commission: string | null;
  needs_no_quotation_confirmation: boolean;
  needs_overpay_vendor_confirmation: boolean;
  needs_overpay_client_confirmation: boolean;
  is_duplicate: boolean;
}

export const PREVIEW_COLUMNS = [
  'error, kind, currency, rate:rate::text, client_base:client_base::text, office_base:office_base::text, has_quotation',
  'client_quoted:client_quoted::text, office_quoted:office_quoted::text, client_paid:client_paid::text, office_paid:office_paid::text',
  'client_balance:client_balance::text, vendor_balance:vendor_balance::text, commission:commission::text',
  'needs_no_quotation_confirmation, needs_overpay_vendor_confirmation, needs_overpay_client_confirmation, is_duplicate',
].join(', ');

export const safeWebLink = (value: string | null | undefined): string | null => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
};
