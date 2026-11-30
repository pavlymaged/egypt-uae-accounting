import { ArrowLeft, ScrollText } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { Field, TextInput } from '../../../components/ui/Field';
import { useI18n } from '../../../i18n/I18nProvider';
import { formatDate } from '../../../lib/dates';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, type BooksAccess } from '../books';
import { subtractText, sumText } from '../entries/entries';
import { isNegativeText, money } from '../transfers/transfers';
import { STATEMENT_COLUMNS, type PartnerBalance, type StatementRow } from './office';

export function PartnerStatement({ access, partner, onBack }: { access: BooksAccess; partner: PartnerBalance; onBack: () => void }) {
  const { t, lang } = useI18n();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<StatementRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('partner_statement', { p_company: access.companyId, p_partner: partner.partner_id, p_from: from || null, p_to: to || null })
      .select(STATEMENT_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows([...(data as unknown as StatementRow[])].sort((a, b) => a.entry_date.localeCompare(b.entry_date)));
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, partner.partner_id, from, to, attempt, t]);

  const totals = useMemo(() => {
    if (!rows) return null;
    const capital = sumText(rows.filter((r) => r.kind === 'capital').map((r) => r.base_amount));
    const distributions = sumText(rows.filter((r) => r.kind === 'distribution').map((r) => r.base_amount));
    const difference = capital !== null && distributions !== null ? subtractText(capital, distributions) : null;
    return { capital, distributions, difference };
  }, [rows]);

  const show = (value: string | null) => (value === null ? '-' : money(value, access.currency));

  return (
    <div className="animate-fade-in space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 transition-colors hover:text-brand-700">
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
        {t('partners.backToList')}
      </button>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{t('partners.statement')}</p>
          <h2 dir="auto" className="text-2xl font-semibold text-ink-900">{partner.name}</h2>
          <span dir="ltr" className="font-mono text-xs text-ink-500">{partner.code}</span>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('partners.from')} optional>
            {(id, d) => <TextInput id={id} aria-describedby={d} type="date" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />}
          </Field>
          <Field label={t('partners.to')} optional>
            {(id, d) => <TextInput id={id} aria-describedby={d} type="date" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />}
          </Field>
          {(from || to) && (
            <Button variant="ghost" onClick={() => { setFrom(''); setTo(''); }}>{t('office.safe.all')}</Button>
          )}
        </div>
      </div>

      {error ? (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>{error}</Alert>
      ) : !rows || !totals ? (
        <Spinner label={t('common.loading')} />
      ) : (
        <Card className="overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState icon={<ScrollText className="h-6 w-6" />} title={t('partners.statementEmpty')} />
          ) : (
            <ul className="divide-y divide-ink-100">
              <li className="hidden grid-cols-[8rem_10rem_1fr_9rem_9rem] gap-4 bg-ink-50 px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-ink-500 md:grid">
                <span>{t('payments.field.date')}</span>
                <span>{t('partners.kind')}</span>
                <span>{t('payments.field.notes')}</span>
                <span className="text-end">{t('office.field.amount')}</span>
                <span className="text-end">{t('office.baseAmount', { currency: access.currency })}</span>
              </li>
              {rows.map((r) => (
                <li key={`${r.kind}-${r.entry_id}`} className="grid gap-x-4 gap-y-1.5 px-4 py-3 text-sm md:grid-cols-[8rem_10rem_1fr_9rem_9rem] md:items-center">
                  <span className="tabular-nums text-ink-900">{formatDate(r.entry_date, lang)}</span>
                  <span>
                    <Badge tone={r.kind === 'capital' ? 'gold' : 'sky'}>{r.kind === 'capital' ? t('partners.kind.capital') : t('partners.kind.distribution')}</Badge>
                  </span>
                  <span dir="auto" className="min-w-0 truncate text-ink-600">{r.notes || '-'}</span>
                  <span dir="ltr" className="tabular-nums text-ink-900 md:text-end rtl:md:text-start">{money(r.amount, r.currency)}</span>
                  <span dir="ltr" className="font-medium tabular-nums text-ink-900 md:text-end rtl:md:text-start">{money(r.base_amount, access.currency)}</span>
                </li>
              ))}
            </ul>
          )}
          <dl className="grid gap-4 border-t border-ink-200 bg-ink-50/70 px-4 py-4 sm:grid-cols-3">
            <Total label={t('partners.totalCapital')} value={show(totals.capital)} />
            <Total label={t('partners.totalDistributions')} value={show(totals.distributions)} />
            <Total label={t('partners.difference')} value={show(totals.difference)} negative={isNegativeText(totals.difference)} strong />
          </dl>
        </Card>
      )}
    </div>
  );
}

function Total({ label, value, negative, strong }: { label: string; value: string; negative?: boolean; strong?: boolean }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</dt>
      <dd dir="ltr" className={`tabular-nums rtl:text-end ${strong ? 'text-lg font-semibold' : 'font-medium'} ${negative ? 'text-red-700' : 'text-ink-900'}`}>{value}</dd>
    </div>
  );
}
