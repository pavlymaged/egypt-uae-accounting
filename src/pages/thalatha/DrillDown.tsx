import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/dates';
import type { Currency } from '../../types';
import { dbErrorText } from '../books/books';
import { subtractText, sumText } from '../books/entries/entries';
import { money } from '../books/transfers/transfers';
import { supabase } from '../../lib/supabase';
import { BASE, categoryName, monthsLabel } from './thalatha';

export type DrillKind = 'revenue' | 'expenses' | 'all';

export interface Drill {
  kind: DrillKind;
  from: string;
  to: string;
  title: string;
}

interface Transaction {
  entry_id: string;
  entry_date: string;
  kind: 'service_fee' | 'expense';
  client_company_code: string | null;
  client_company_name: string | null;
  category_code: string | null;
  category_name: string | null;
  description: string | null;
  currency: Currency;
  amount: string;
  base_amount: string;
  months: string[] | null;
  account_name: string | null;
}

const COLUMNS =
  'entry_id, entry_date, kind, client_company_code, client_company_name, category_code, category_name, description, currency, amount:amount::text, base_amount:base_amount::text, months, account_name';

export function DrillDown({ drill, onClose }: { drill: Drill; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('thalatha_transactions', { p_kind: drill.kind, p_from: drill.from, p_to: drill.to })
      .select(COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows(data as unknown as Transaction[]);
      });
    return () => {
      cancelled = true;
    };
  }, [drill, t]);

  const totals = useMemo(() => {
    if (!rows) return null;
    const revenue = sumText(rows.filter((r) => r.kind === 'service_fee').map((r) => r.base_amount));
    const expenses = sumText(rows.filter((r) => r.kind === 'expense').map((r) => r.base_amount));
    const net = revenue !== null && expenses !== null ? subtractText(revenue, expenses) : null;
    return { revenue, expenses, net };
  }, [rows]);
  const footer: { label: string; value: string | null }[] = !totals
    ? []
    : drill.kind === 'revenue'
      ? [{ label: t('thalatha.drill.total', { count: rows?.length ?? 0 }), value: totals.revenue }]
      : drill.kind === 'expenses'
        ? [{ label: t('thalatha.drill.total', { count: rows?.length ?? 0 }), value: totals.expenses }]
        : [
            { label: t('thalatha.dash.revenue'), value: totals.revenue },
            { label: t('thalatha.dash.expenses'), value: totals.expenses },
            { label: t('thalatha.dash.net'), value: totals.net },
          ];
  const th = 'px-4 py-3 text-start text-xs font-medium uppercase tracking-wide text-ink-500';
  const thEnd = `${th} text-end`;

  return (
    <Card className="animate-fade-in overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-ink-100 p-4">
        <div>
          <h3 className="font-semibold text-ink-900">{drill.title}</h3>
          <p dir="ltr" className="text-sm tabular-nums text-ink-500 rtl:text-end">{`${drill.from} → ${drill.to}`}</p>
        </div>
        <Button variant="ghost" icon={<X className="h-4 w-4" />} onClick={onClose}>{t('common.close')}</Button>
      </div>
      {error && <div className="p-4"><Alert tone="error">{error}</Alert></div>}
      {!error && !rows && <div className="p-4"><Spinner label={t('common.loading')} /></div>}
      {rows && rows.length === 0 && <EmptyState icon={<X className="h-6 w-6" />} title={t('thalatha.drill.empty')} />}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-ink-50/60">
              <tr>
                <th className={th}>{t('payments.field.date')}</th>
                <th className={th}>{t('thalatha.drill.who')}</th>
                <th className={th}>{t('thalatha.drill.description')}</th>
                <th className={thEnd}>{t('payments.field.amount')}</th>
                <th className={thEnd}>{t('thalatha.drill.base', { currency: BASE })}</th>
                <th className={th}>{t('serviceFees.field.months')}</th>
                <th className={th}>{t('payments.field.account')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {rows.map((r) => (
                <tr key={r.entry_id} className="hover:bg-brand-50/30">
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-ink-800">{formatDate(r.entry_date, lang)}</td>
                  <td className="px-4 py-3">
                    {r.kind === 'service_fee' ? (
                      <span className="text-ink-900">
                        <span className="me-1.5 font-mono text-xs text-ink-500">{r.client_company_code}</span>
                        <span dir="auto">{r.client_company_name}</span>
                      </span>
                    ) : (
                      <Badge tone="gold">{categoryName(lang, r.category_name, null)}</Badge>
                    )}
                  </td>
                  <td dir="auto" className="px-4 py-3 text-ink-700">{r.description}</td>
                  <td dir="ltr" className="whitespace-nowrap px-4 py-3 text-end tabular-nums text-ink-800 rtl:text-start">{money(r.amount, r.currency)}</td>
                  <td dir="ltr" className={`whitespace-nowrap px-4 py-3 text-end font-medium tabular-nums rtl:text-start ${r.kind === 'expense' ? 'text-red-700' : 'text-emerald-700'}`}>
                    {money(r.base_amount, BASE)}
                  </td>
                  <td dir="ltr" className="whitespace-nowrap px-4 py-3 tabular-nums text-ink-700 rtl:text-end">{monthsLabel(r.months, t('serviceFees.monthsTo')) || '—'}</td>
                  <td dir="auto" className="px-4 py-3 text-ink-700">{r.account_name}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-ink-200 bg-ink-50/60">
              {footer.map((f) => (
                <tr key={f.label}>
                  <td colSpan={4} className="px-4 py-2.5 font-semibold text-ink-900">{f.label}</td>
                  <td dir="ltr" className="whitespace-nowrap px-4 py-2.5 text-end font-semibold tabular-nums text-ink-900 rtl:text-start">{f.value === null ? '—' : money(f.value, BASE)}</td>
                  <td colSpan={2} />
                </tr>
              ))}
            </tfoot>
          </table>
        </div>
      )}
      {rows && rows.length > 0 && drill.kind === 'all' && <p className="border-t border-ink-100 px-4 py-3 text-xs text-ink-500">{t('thalatha.drill.allNote')}</p>}
    </Card>
  );
}
