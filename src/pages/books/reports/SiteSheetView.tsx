import { CheckCircle2, ScrollText, AlertTriangle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { trimZeros } from '../../../lib/decimal';
import { matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, type BooksAccess } from '../books';
import { isZeroText, sumText } from '../entries/entries';
import { ListToolbar } from '../ListToolbar';
import { money } from '../transfers/transfers';
import { Amount, ReportIntro } from './ReportParts';
import { ExportButton } from './ReportExport';
import { SITE_COLUMNS, tdClass, tdEnd, thClass, thEnd, type SiteRow } from './reports';

const BASE_COLUMNS = ['income', 'expenses', 'fee', 'remaining', 'funds_held', 'difference'] as const;
type BaseColumn = (typeof BASE_COLUMNS)[number];

export function SiteSheetView({ access }: { access: BooksAccess }) {
  const { t } = useI18n();
  const [rows, setRows] = useState<SiteRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('report_site_sheet', { p_company: access.companyId })
      .select(SITE_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows(data as unknown as SiteRow[]);
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt, t]);

  const visible = useMemo(() => (rows ?? []).filter((r) => matchesQuery(query, [r.project_code, r.project_name, r.client_name])), [rows, query]);

  const totals = useMemo(() => {
    const out = {} as Record<BaseColumn, string | null>;
    for (const c of BASE_COLUMNS) out[c] = sumText(visible.map((r) => r[c]));
    return out;
  }, [visible]);

  const label: Record<BaseColumn, string> = {
    income: t('reports.site.income'),
    expenses: t('reports.site.expenses'),
    fee: t('reports.site.fee'),
    remaining: t('reports.site.remaining'),
    funds_held: t('reports.site.fundsHeld'),
    difference: t('reports.site.difference'),
  };

  return (
    <div className="space-y-4">
      <ReportIntro text={t('reports.site.intro', { currency: access.currency })} actions={<ExportButton report="site_sheet" />} />

      {error && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error}
        </Alert>
      )}
      {!error && !rows && <Spinner label={t('common.loading')} />}

      {rows && (
        <Card className="animate-fade-in overflow-hidden">
          <ListToolbar query={query} onQuery={setQuery} placeholder={t('reports.site.search')} />
          {visible.length === 0 ? (
            <EmptyState icon={<ScrollText className="h-6 w-6" />} title={rows.length === 0 ? t('reports.site.empty') : t('books.noMatch')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px]">
                <thead className="border-b border-ink-200 bg-ink-50/60">
                  <tr>
                    <th className={thClass}>{t('reports.site.project')}</th>
                    <th className={thClass}>{t('reports.site.client')}</th>
                    {BASE_COLUMNS.map((c) => (
                      <th key={c} className={thEnd}>{label[c]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {visible.map((r) => (
                    <SiteSheetRow key={r.project_id} row={r} access={access} />
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-ink-200 bg-ink-50/60">
                  <tr>
                    <td className={`${tdClass} font-semibold text-ink-900`} colSpan={2}>
                      {t('reports.total')}
                    </td>
                    {BASE_COLUMNS.map((c) => (
                      <td key={c} className={tdEnd}>
                        {totals[c] === null ? '—' : <Amount value={totals[c]} currency={access.currency} strong />}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function SiteSheetRow({ row: r, access }: { row: SiteRow; access: BooksAccess }) {
  const { t } = useI18n();
  const matches = isZeroText(r.difference);
  const fixed = r.fee_method === 'fixed' && r.fixed_fee_total !== null && r.fixed_fee_currency;
  const feeCurrency = r.fixed_fee_currency ?? access.currency;
  return (
    <tr className="transition-colors hover:bg-brand-50/30">
      <td className={tdClass}>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span dir="ltr" className="font-mono text-xs font-semibold text-brand-700">{r.project_code}</span>
          <span dir="auto" className="font-medium text-ink-900">{r.project_name}</span>
          {!r.is_active && <Badge tone="neutral">{t('reports.site.inactive')}</Badge>}
        </p>
        {fixed && (
          <p className="mt-1 text-xs text-ink-500">
            {t('reports.site.fixedStatus', {
              total: money(r.fixed_fee_total, feeCurrency),
              percent: trimZeros(r.completion_percent ?? '0'),
              charged: money(r.fixed_fee_charged, feeCurrency),
              left: money(r.fixed_fee_remaining, feeCurrency),
            })}
          </p>
        )}
        {!isZeroText(r.fee_direct) && (
          <p className="mt-1 text-xs font-medium text-gold-800">{t('reports.site.feeDirect', { amount: money(r.fee_direct, access.currency) })}</p>
        )}
      </td>
      <td className={tdClass}>
        <span dir="auto">{r.client_name || '—'}</span>
      </td>
      <td className={tdEnd}><Amount value={r.income} currency={access.currency} /></td>
      <td className={tdEnd}><Amount value={r.expenses} currency={access.currency} /></td>
      <td className={tdEnd}><Amount value={r.fee} currency={access.currency} /></td>
      <td className={tdEnd}><Amount value={r.remaining} currency={access.currency} strong /></td>
      <td className={tdEnd}><Amount value={r.funds_held} currency={access.currency} /></td>
      <td className={tdEnd}>
        {matches ? (
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            0
          </span>
        ) : (
          <span className="inline-flex flex-col items-end gap-0.5">
            <Amount value={r.difference} currency={access.currency} strong />
            <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              {t('reports.site.mismatch')}
            </span>
          </span>
        )}
      </td>
    </tr>
  );
}
