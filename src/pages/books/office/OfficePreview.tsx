import { Calculator } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Spinner } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { trimZeros } from '../../../lib/decimal';
import { supabase } from '../../../lib/supabase';
import type { Currency } from '../../../types';
import { dbErrorText } from '../books';
import { money } from '../transfers/transfers';
import { OFFICE_PREVIEW_COLUMNS, type OfficePreviewRow } from './office';

export interface OfficePreviewInput {
  companyId: string;
  accountId: string;
  amount: string;
  rate: string | null;
}

export type OfficePreviewState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; row: OfficePreviewRow }
  | { kind: 'error'; message: string };

// Each input change cancels the pending call, so answers to older inputs are dropped.
export function useOfficePreview(input: OfficePreviewInput | null): OfficePreviewState {
  const { t } = useI18n();
  const [state, setState] = useState<OfficePreviewState>({ kind: 'idle' });
  const key = input ? JSON.stringify(input) : '';

  useEffect(() => {
    if (!key) {
      setState({ kind: 'idle' });
      return;
    }
    const input = JSON.parse(key) as OfficePreviewInput;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setState({ kind: 'loading' });
      const { data, error } = await supabase
        .rpc('preview_office_amount', { p_company: input.companyId, p_account: input.accountId, p_amount: input.amount, p_rate: input.rate })
        .select(OFFICE_PREVIEW_COLUMNS);
      if (cancelled) return;
      const row = Array.isArray(data) ? (data[0] as unknown as OfficePreviewRow | undefined) : undefined;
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

export function OfficePreviewBox({ state, baseCurrency }: { state: OfficePreviewState; baseCurrency: Currency }) {
  const { t } = useI18n();
  if (state.kind === 'idle') return null;
  if (state.kind === 'loading') return <div className="rounded-xl border border-ink-200 p-3"><Spinner label={t('payments.preview.loading')} /></div>;
  if (state.kind === 'error') return <p role="status" dir="auto" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{state.message}</p>;

  const r = state.row;
  const currency = r.currency ?? baseCurrency;
  return (
    <div role="status" className="animate-fade-in space-y-1.5 rounded-xl border border-brand-200 bg-brand-50/60 p-4 text-sm">
      <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-brand-800">
        <Calculator className="h-4 w-4" />
        {t('payments.preview.title')}
      </p>
      <p className="text-ink-800">{t('office.preview.currency', { currency })}</p>
      {currency !== baseCurrency && r.rate && (
        <p dir="ltr" className="tabular-nums text-ink-800 rtl:text-end">{`1 ${currency} = ${trimZeros(r.rate)} ${baseCurrency}`}</p>
      )}
      <p className="font-semibold tabular-nums text-ink-900">{t('office.preview.base', { amount: money(r.base_amount, baseCurrency) })}</p>
      <p className="tabular-nums text-ink-800">{t('office.preview.holds', { balance: money(r.account_balance, currency) })}</p>
    </div>
  );
}
