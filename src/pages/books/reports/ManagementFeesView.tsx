import { BadgePercent } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner, type BadgeTone } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { formatDate } from '../../../lib/dates';
import { trimZeros } from '../../../lib/decimal';
import { ratePercent } from '../../../lib/rates';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, type BooksAccess } from '../books';
import { sumText } from '../entries/entries';
import { Amount, DateFilter, ProjectFilter, ReportIntro } from './ReportParts';
import { ExportButton } from './ReportExport';
import { FEE_COLUMNS, FEE_KIND_LABEL, tdClass, tdEnd, thClass, thEnd, type FeeRow, type ProjectChoice } from './reports';

const KIND_TONE: Record<string, BadgeTone> = { percent_on_payment: 'brand', fixed_deducted: 'gold', fixed_direct: 'sky' };

export function ManagementFeesView({ access, projects }: { access: BooksAccess; projects: ProjectChoice[] }) {
  const { t, lang } = useI18n();
  const [project, setProject] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<FeeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('report_management_fees', { p_company: access.companyId, p_project: project || null, p_from: from || null, p_to: to || null })
      .select(FEE_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows(data as unknown as FeeRow[]);
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, project, from, to, attempt, t]);

  const total = rows ? sumText(rows.map((r) => r.fee_base_amount)) : null;

  return (
    <div className="space-y-4">
      <ReportIntro text={t('reports.fees.intro', { currency: access.currency })} actions={<ExportButton report="fees" params={{ project, from, to }} />} />

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <ProjectFilter projects={projects} value={project} onChange={setProject} />
          <DateFilter label={t('payments.from')} value={from} onChange={setFrom} />
          <DateFilter label={t('payments.to')} value={to} onChange={setTo} />
        </div>
      </Card>

      {error && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error}
        </Alert>
      )}
      {!error && !rows && <Spinner label={t('common.loading')} />}

      {rows && (
        <Card className="animate-fade-in overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState icon={<BadgePercent className="h-6 w-6" />} title={t('reports.fees.empty')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px]">
                <thead className="border-b border-ink-200 bg-ink-50/60">
                  <tr>
                    <th className={thClass}>{t('reports.col.date')}</th>
                    <th className={thClass}>{t('reports.col.project')}</th>
                    <th className={thClass}>{t('reports.site.client')}</th>
                    <th className={thClass}>{t('reports.fees.kind')}</th>
                    <th className={thEnd}>{t('reports.fees.payment')}</th>
                    <th className={thEnd}>{t('reports.fees.rate')}</th>
                    <th className={thEnd}>{t('reports.fees.fee')}</th>
                    <th className={thEnd}>{t('reports.col.base', { currency: access.currency })}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {rows.map((r, i) => {
                    const percent = r.kind === 'percent_on_payment';
                    return (
                      <tr key={`${r.entry_id}-${i}`} className="transition-colors hover:bg-brand-50/30">
                        <td className={`${tdClass} whitespace-nowrap`}>{formatDate(r.event_date, lang)}</td>
                        <td className={tdClass}>
                          <span dir="ltr" className="font-mono text-xs font-semibold text-brand-700">{r.project_code}</span>
                          <span dir="auto" className="block text-ink-800">{r.project_name}</span>
                        </td>
                        <td className={tdClass}><span dir="auto">{r.client_name || '—'}</span></td>
                        <td className={tdClass}>
                          <Badge tone={KIND_TONE[r.kind] ?? 'neutral'}>{FEE_KIND_LABEL[r.kind] ? t(FEE_KIND_LABEL[r.kind]) : r.kind}</Badge>
                          {!percent && r.milestone_percent !== null && (
                            <span className="mt-1 block text-xs text-ink-500">{t('reports.fees.milestone', { percent: trimZeros(r.milestone_percent) })}</span>
                          )}
                        </td>
                        <td className={tdEnd}>{percent && r.basis_amount !== null ? <Amount value={r.basis_amount} currency={r.currency} /> : <span className="text-ink-400">—</span>}</td>
                        <td className={`${tdEnd} tabular-nums text-ink-700`}>{percent && r.fee_rate !== null ? <span dir="ltr">{ratePercent(r.fee_rate)}</span> : <span className="text-ink-400">—</span>}</td>
                        <td className={tdEnd}><Amount value={r.fee_amount} currency={r.currency} /></td>
                        <td className={tdEnd}><Amount value={r.fee_base_amount} currency={access.currency} strong /></td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-ink-200 bg-ink-50/60">
                  <tr>
                    <td colSpan={7} className={`${tdClass} font-semibold text-ink-900`}>{t('reports.grandTotal')}</td>
                    <td className={tdEnd}>{total === null ? '—' : <Amount value={total} currency={access.currency} strong />}</td>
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
