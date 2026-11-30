import { Calculator } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Spinner } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import type { Currency } from '../../../types';
import { dbErrorText } from '../books';
import { absText, isNegativeText, money } from '../transfers/transfers';
import { isPaymentKind, KIND_LABEL, PREVIEW_COLUMNS, type VendorPaymentPreviewRow } from './vendorPayments';

export interface VendorPreviewInput {
  companyId: string;
  entryId: string | null;
  engagementId: string;
  date: string;
  accountId: string | null;
  currency: Currency | null;
  client: string;
  office: string;
  rate: string | null;
  refund: boolean;
}

export type VendorPreviewState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; row: VendorPaymentPreviewRow }
  | { kind: 'error'; message: string };

// Each input change cancels the pending call, so answers to older inputs are dropped.
export function useVendorPaymentPreview(input: VendorPreviewInput | null): VendorPreviewState {
  const { t } = useI18n();
  const [state, setState] = useState<VendorPreviewState>({ kind: 'idle' });
  const key = input ? JSON.stringify(input) : '';

  useEffect(() => {
    if (!key) {
      setState({ kind: 'idle' });
      return;
    }
    const input = JSON.parse(key) as VendorPreviewInput;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setState({ kind: 'loading' });
      const { data, error } = await supabase
        .rpc('preview_vendor_payment', {
          p_company: input.companyId,
          p_entry: input.entryId,
          p_engagement: input.engagementId,
          p_date: input.date,
          p_account: input.accountId,
          p_currency: input.currency,
          p_client: input.client,
          p_office: input.office,
          p_rate: input.rate,
          p_refund: input.refund,
        })
        .select(PREVIEW_COLUMNS);
      if (cancelled) return;
      const row = Array.isArray(data) ? (data[0] as unknown as VendorPaymentPreviewRow | undefined) : undefined;
      if (error || !row) return setState({ kind: 'error', message: dbErrorText(error, t) });
      if (row.error) return setState({ kind: 'error', message: row.error });
      setState({ kind: 'ready', row });
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key, t]);

  return state;
}

export function VendorPaymentPreviewBox({ state, refund, fallbackCurrency }: { state: VendorPreviewState; refund: boolean; fallbackCurrency: Currency }) {
  const { t } = useI18n();
  if (state.kind === 'idle') return null;
  if (state.kind === 'loading') return <div className="rounded-xl border border-ink-200 p-3"><Spinner label={t('payments.preview.loading')} /></div>;
  if (state.kind === 'error') return <p role="status" dir="auto" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{state.message}</p>;

  const r = state.row;
  const cur = r.currency ?? fallbackCurrency;
  const kindWords = isPaymentKind(r.kind) ? t(KIND_LABEL[r.kind]) : (r.kind ?? '-');
  const absorbed = isNegativeText(r.commission);
  return (
    <div role="status" className="animate-fade-in space-y-1.5 rounded-xl border border-brand-200 bg-brand-50/60 p-4 text-sm">
      <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-brand-800">
        <Calculator className="h-4 w-4" />
        {t('payments.preview.title')}
      </p>
      <Line strong text={refund ? t('vendorPayments.preview.refundOf', { kind: kindWords }) : kindWords} />
      <Line
        strong
        text={absorbed ? t('vendorPayments.preview.absorbed', { amount: money(absText(r.commission), cur) }) : t('vendorPayments.preview.commission', { amount: money(r.commission, cur) })}
      />
      <Line
        text={t('vendorPayments.preview.position', {
          clientQuoted: money(r.client_quoted, cur),
          officeQuoted: money(r.office_quoted, cur),
          clientPaid: money(r.client_paid, cur),
          officePaid: money(r.office_paid, cur),
          clientBalance: money(r.client_balance, cur),
          vendorBalance: money(r.vendor_balance, cur),
        })}
      />
      {r.has_quotation === false && <p dir="auto" className="font-medium text-amber-800">{t('vendorPayments.preview.noQuotation')}</p>}
    </div>
  );
}

function Line({ text, strong }: { text: string; strong?: boolean }) {
  return <p dir="auto" className={`tabular-nums ${strong ? 'font-semibold text-ink-900' : 'text-ink-800'}`}>{text}</p>;
}
