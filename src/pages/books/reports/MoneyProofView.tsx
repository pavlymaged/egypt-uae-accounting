import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Card, Spinner } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, type BooksAccess, type CashKind } from '../books';
import { isZeroText } from '../entries/entries';
import { Amount, DateFilter, ReportIntro } from './ReportParts';
import { ExportButton } from './ReportExport';
import { PROOF_COLUMNS, PROOF_LABEL, type ProofRow } from './reports';

const BLOCKS = [
  { items: 'cash', total: 'cash_total', title: 'reports.proof.cashBlock' },
  { items: 'funds', total: 'funds_total', title: 'reports.proof.fundsBlock' },
  { items: 'equity', total: 'equity_total', title: 'reports.proof.equityBlock' },
] as const;

const CASH_LABEL = /^(.*) \((bank|main_cash|emergency_bank|extra|custody)\)$/;

export function MoneyProofView({ access, today }: { access: BooksAccess; today: string }) {
  const { t, lang } = useI18n();
  const [asOf, setAsOf] = useState(today);
  const [rows, setRows] = useState<ProofRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('report_money_proof', { p_company: access.companyId, p_as_of: asOf || null })
      .select(PROOF_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows([...(data as unknown as ProofRow[])].sort((a, b) => a.sort_no - b.sort_no || a.item_label.localeCompare(b.item_label)));
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, asOf, attempt, t]);

  const bySection = useMemo(() => {
    const map = new Map<string, ProofRow[]>();
    for (const r of rows ?? []) map.set(r.section, [...(map.get(r.section) ?? []), r]);
    return map;
  }, [rows]);

  const label = (r: ProofRow) => {
    const fixed = PROOF_LABEL[r.item_key];
    if (fixed && lang !== 'en') return t(fixed);
    if (r.section === 'cash') {
      const match = CASH_LABEL.exec(r.item_label);
      if (match) return `${match[1]} · ${t(`cash.kind.${match[2]}` as `cash.kind.${CashKind}`)}`;
    }
    if (r.section === 'funds') return `${r.item_key.replace(/^funds:/, '')} - ${r.item_label}`;
    return r.item_label;
  };

  const proof = bySection.get('proof') ?? [];

  return (
    <div className="space-y-4">
      <ReportIntro text={t('reports.proof.intro', { currency: access.currency })} actions={<ExportButton report="money_proof" params={{ to: asOf || today }} />} />

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <DateFilter label={t('reports.proof.asOf')} value={asOf} onChange={setAsOf} />
          {asOf !== today && (
            <Button variant="ghost" onClick={() => setAsOf(today)}>
              {t('reports.proof.today')}
            </Button>
          )}
        </div>
      </Card>

      {error && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error}
        </Alert>
      )}
      {!error && !rows && <Spinner label={t('common.loading')} />}

      {rows && (
        <div className="animate-fade-in space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            {BLOCKS.map((block) => {
              const items = bySection.get(block.items) ?? [];
              const total = bySection.get(block.total)?.[0];
              return (
                <Card key={block.items} className="flex flex-col overflow-hidden">
                  <p className="border-b border-ink-100 bg-ink-50/60 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink-500">{t(block.title)}</p>
                  <ul className="flex-1 divide-y divide-ink-50">
                    {items.length === 0 && <li className="px-5 py-3 text-sm text-ink-500">{t('reports.proof.none')}</li>}
                    {items.map((r) => (
                      <li key={r.item_key} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
                        <span dir="auto" className="min-w-0 text-ink-700">{label(r)}</span>
                        <Amount value={r.amount} currency={access.currency} />
                      </li>
                    ))}
                  </ul>
                  {total && (
                    <div className="flex items-center justify-between gap-4 border-t border-ink-200 px-5 py-3 text-sm">
                      <span className="font-semibold text-ink-900">{label(total)}</span>
                      <Amount value={total.amount} currency={access.currency} strong />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          <Card className="overflow-hidden">
            {proof.map((r) => {
              const isDifference = r.item_key === 'difference';
              const ok = isZeroText(r.amount);
              return (
                <div
                  key={r.item_key}
                  className={`flex items-center justify-between gap-4 px-5 py-4 ${isDifference ? (ok ? 'border-t border-emerald-100 bg-emerald-50/70' : 'border-t border-red-200 bg-red-50') : ''}`}
                >
                  <span className={`inline-flex items-center gap-2 font-semibold ${isDifference ? (ok ? 'text-emerald-800' : 'text-red-800') : 'text-ink-900'}`}>
                    {isDifference && (ok ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />)}
                    {label(r)}
                  </span>
                  {isDifference ? (
                    <span dir="ltr" className={`text-lg font-semibold tabular-nums ${ok ? 'text-emerald-700' : 'text-red-700'}`}>
                      {ok ? '0' : <Amount value={r.amount} currency={access.currency} strong />}
                    </span>
                  ) : (
                    <Amount value={r.amount} currency={access.currency} strong />
                  )}
                </div>
              );
            })}
          </Card>
        </div>
      )}
    </div>
  );
}
