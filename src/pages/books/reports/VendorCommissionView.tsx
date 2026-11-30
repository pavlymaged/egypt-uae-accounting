import { Scale } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import type { Currency } from '../../../types';
import { dbErrorText, type BooksAccess } from '../books';
import { sumText } from '../entries/entries';
import { ListToolbar } from '../ListToolbar';
import { VENDOR_BALANCE_COLUMNS, type VendorBalance } from '../vendorPayments/vendorPayments';
import { Amount, ProjectFilter, ReportIntro } from './ReportParts';
import { ExportButton } from './ReportExport';
import { tdClass, tdEnd, thClass, thEnd, type ProjectChoice } from './reports';

export function VendorCommissionView({ access, projects }: { access: BooksAccess; projects: ProjectChoice[] }) {
  const { t } = useI18n();
  const [project, setProject] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<VendorBalance[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    let request = supabase.from('vendor_balances').select(VENDOR_BALANCE_COLUMNS).eq('company_id', access.companyId);
    if (project) request = request.eq('project_id', project);
    request
      .order('project_code')
      .order('vendor_code')
      .order('currency')
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows(data as unknown as VendorBalance[]);
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, project, attempt, t]);

  const visible = useMemo(
    () => (rows ?? []).filter((r) => matchesQuery(query, [r.vendor_code, r.vendor_name, r.project_code, r.project_name])),
    [rows, query],
  );

  const totals = useMemo(() => {
    const currencies = [...new Set(visible.map((r) => r.currency))].sort() as Currency[];
    return currencies.map((currency) => {
      const items = visible.filter((r) => r.currency === currency);
      return {
        currency,
        total: sumText(items.map((r) => r.total_commission)),
        collected: sumText(items.map((r) => r.collected_commission)),
      };
    });
  }, [visible]);

  return (
    <div className="space-y-4">
      <ReportIntro text={t('reports.vendors.intro')} actions={<ExportButton report="vendor_balances" params={{ project }} />} />

      {error && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error}
        </Alert>
      )}

      <Card className="overflow-hidden">
        <ListToolbar query={query} onQuery={setQuery} placeholder={t('vendorBalances.search')}>
          <ProjectFilter projects={projects} value={project} onChange={setProject} />
        </ListToolbar>
        {!error && !rows && <Spinner label={t('common.loading')} />}
        {rows && visible.length === 0 && (
          <EmptyState icon={<Scale className="h-6 w-6" />} title={rows.length === 0 ? t('vendorBalances.empty') : t('books.noMatch')} />
        )}
        {visible.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px]">
              <thead className="border-y border-ink-200 bg-ink-50/60">
                <tr>
                  <th className={thClass}>{t('reports.col.vendor')}</th>
                  <th className={thClass}>{t('reports.col.project')}</th>
                  <th className={thClass}>{t('reports.cash.currency')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.clientQuoted')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.clientPaid')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.clientBalance')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.officeQuoted')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.officePaid')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.vendorBalance')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.totalCommission')}</th>
                  <th className={thEnd}>{t('vendorBalances.col.collectedCommission')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {visible.map((r) => (
                  <tr key={`${r.engagement_id}-${r.currency}`} className="transition-colors hover:bg-brand-50/30">
                    <td className={tdClass}>
                      <span dir="ltr" className="font-mono text-xs font-semibold text-gold-800">{r.vendor_code}</span>
                      <span dir="auto" className="block text-ink-900">{r.vendor_name}</span>
                      {r.no_approved_quotation && <Badge tone="warning">{t('vendorPayments.badge.noQuotation')}</Badge>}
                    </td>
                    <td className={tdClass}>
                      <span dir="ltr" className="font-mono text-xs font-semibold text-brand-700">{r.project_code}</span>
                      <span dir="auto" className="block text-ink-800">{r.project_name}</span>
                    </td>
                    <td className={tdClass}><span dir="ltr">{r.currency}</span></td>
                    <td className={tdEnd}><Amount value={r.client_quoted} currency={r.currency} /></td>
                    <td className={tdEnd}><Amount value={r.client_paid} currency={r.currency} /></td>
                    <td className={tdEnd}><Amount value={r.client_balance} currency={r.currency} /></td>
                    <td className={tdEnd}><Amount value={r.office_quoted} currency={r.currency} /></td>
                    <td className={tdEnd}><Amount value={r.office_paid} currency={r.currency} /></td>
                    <td className={tdEnd}><Amount value={r.vendor_balance} currency={r.currency} /></td>
                    <td className={tdEnd}><Amount value={r.total_commission} currency={r.currency} strong /></td>
                    <td className={tdEnd}><Amount value={r.collected_commission} currency={r.currency} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-ink-200 bg-ink-50/60">
                {totals.map((g) => (
                  <tr key={g.currency}>
                    <td colSpan={9} className={`${tdClass} font-semibold text-ink-900`}>{t('reports.vendors.currencyTotal', { currency: g.currency })}</td>
                    <td className={tdEnd}>{g.total === null ? '—' : <Amount value={g.total} currency={g.currency} strong />}</td>
                    <td className={tdEnd}>{g.collected === null ? '—' : <Amount value={g.collected} currency={g.currency} strong />}</td>
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
