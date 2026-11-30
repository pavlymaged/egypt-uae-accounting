import { CalendarRange, Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Card, Spinner } from '../../../components/ui/Feedback';
import { TextInput } from '../../../components/ui/Field';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import type { BooksAccess } from '../books';
import { dbErrorText } from '../books';
import { isNegativeText, money } from '../transfers/transfers';
import { INCOME_TYPE_LABEL, SAFE_COLUMNS, SAFE_LABEL, type SafeRow } from './office';

type Range = { from: string; to: string };

const ITEM_SECTIONS = ['income', 'cost', 'distribution'];
const TOTAL_SECTIONS = ['income_total', 'cost_total', 'distribution_total'];
const HEADLINE_SECTIONS = ['profit', 'net'];

export function OfficeSafeView({ access, today }: { access: BooksAccess; today: string }) {
  const { t, lang } = useI18n();
  const [range, setRange] = useState<Range>({ from: '', to: '' });
  const [rows, setRows] = useState<SafeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('office_safe', { p_company: access.companyId, p_from: range.from || null, p_to: range.to || null })
      .select(SAFE_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows([...(data as unknown as SafeRow[])].sort((a, b) => a.sort_no - b.sort_no || a.item_key.localeCompare(b.item_key)));
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, range, attempt, t]);

  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const lastDay = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    return String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
  }, [month]);
  const shortcuts: { key: string; label: string; range: Range }[] = [
    { key: 'month', label: t('office.safe.thisMonth'), range: { from: `${month}-01`, to: `${month}-${lastDay}` } },
    { key: 'year', label: t('office.safe.thisYear'), range: { from: `${year}-01-01`, to: `${year}-12-31` } },
    { key: 'all', label: t('office.safe.all'), range: { from: '', to: '' } },
  ];

  const label = (r: SafeRow) => {
    if (lang === 'en') return r.item_label;
    const fixed = SAFE_LABEL[r.item_key];
    if (fixed) return t(fixed);
    if (r.item_key.startsWith('office_income:')) {
      const typeKey = INCOME_TYPE_LABEL[r.item_key.slice('office_income:'.length)];
      if (typeKey) return t(typeKey);
    }
    return r.item_label;
  };

  const sectionTitle: Record<string, string> = {
    income: t('office.safe.income'),
    cost: t('office.safe.costs'),
    distribution: t('office.safe.distributions'),
  };

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm leading-relaxed text-ink-600">{t('office.safe.intro')}</p>

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-ink-500">
            {t('payments.from')}
            <TextInput type="date" dir="ltr" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} className="w-44" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium uppercase tracking-wide text-ink-500">
            {t('payments.to')}
            <TextInput type="date" dir="ltr" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} className="w-44" />
          </label>
          <div className="flex flex-wrap gap-2">
            {shortcuts.map((s) => {
              const active = s.range.from === range.from && s.range.to === range.to;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setRange(s.range)}
                  className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${active ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-ink-200 text-ink-600 hover:border-ink-300 hover:bg-ink-50'}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-ink-500">
          <CalendarRange className="h-4 w-4" />
          {t('office.safe.inCurrency', { currency: access.currency })}
        </p>
      </Card>

      {error && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error}
        </Alert>
      )}
      {!error && !rows && <Spinner label={t('common.loading')} />}

      {rows && (
        <Card className="animate-fade-in overflow-hidden">
          <ul>
            {rows.map((r, i) => {
              const startsSection = ITEM_SECTIONS.includes(r.section) && rows[i - 1]?.section !== r.section;
              const headline = HEADLINE_SECTIONS.includes(r.section);
              const total = TOTAL_SECTIONS.includes(r.section);
              const negative = isNegativeText(r.amount);
              return (
                <li key={`${r.sort_no}-${r.item_key}`}>
                  {startsSection && (
                    <p className="border-t border-ink-100 bg-ink-50/60 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-ink-500 first:border-t-0">
                      {sectionTitle[r.section]}
                    </p>
                  )}
                  {r.section === 'distribution_total' && !rows.some((x) => x.section === 'distribution') && (
                    <p className="border-t border-ink-100 bg-ink-50/60 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-ink-500">{sectionTitle.distribution}</p>
                  )}
                  <div
                    className={`flex items-center justify-between gap-4 px-5 ${
                      headline
                        ? 'border-y border-brand-100 bg-brand-50/70 py-4'
                        : total
                          ? 'border-t border-ink-200 py-3'
                          : 'py-2.5'
                    }`}
                  >
                    <span dir="auto" className={headline ? 'text-base font-semibold text-brand-900' : total ? 'text-sm font-semibold text-ink-900' : 'ps-3 text-sm text-ink-700'}>
                      {label(r)}
                    </span>
                    <span
                      dir="ltr"
                      className={`tabular-nums ${headline ? 'text-lg font-semibold' : total ? 'text-sm font-semibold' : 'text-sm'} ${negative ? 'text-red-700' : headline ? 'text-brand-900' : 'text-ink-900'}`}
                    >
                      {money(r.amount, access.currency)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        {t('office.safe.capitalNote')}
      </p>
    </div>
  );
}
