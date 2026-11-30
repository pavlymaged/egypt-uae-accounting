import { ChevronRight, HardHat, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner, type BadgeTone } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import { CASH_KINDS, dbErrorText, type BooksAccess } from '../books';
import { sumText } from '../entries/entries';
import { AccountStatementView } from './AccountStatementView';
import { Amount, ReportIntro } from './ReportParts';
import { ExportButton } from './ReportExport';
import { CASH_GROUP_LABEL, CASH_REPORT_COLUMNS, CUSTODY_LABEL, tdClass, tdEnd, thClass, thEnd, type CashRow } from './reports';

const CUSTODY_TONE: Record<string, BadgeTone> = { engineer_holds: 'warning', company_owes_engineer: 'danger', settled: 'success' };

export function CashReportView({ access }: { access: BooksAccess }) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<CashRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('report_cash', { p_company: access.companyId })
      .select(CASH_REPORT_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setRows(data as unknown as CashRow[]);
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt, t]);

  const groups = useMemo(
    () =>
      CASH_KINDS.map((kind) => {
        const items = (rows ?? []).filter((r) => r.kind === kind);
        return { kind, items, total: sumText(items.map((r) => r.base_balance)) };
      }).filter((g) => g.items.length > 0),
    [rows],
  );

  const openAccount = (id: string | null) =>
    setParams((prev) => {
      const query = new URLSearchParams(prev);
      if (id) query.set('account', id);
      else query.delete('account');
      return query;
    });

  const selectedId = params.get('account');
  const selected = rows?.find((r) => r.account_id === selectedId) ?? null;
  if (selected) return <AccountStatementView access={access} account={selected} onBack={() => openAccount(null)} />;

  return (
    <div className="space-y-4">
      <ReportIntro text={t('reports.cash.intro', { currency: access.currency })} actions={<ExportButton report="cash" />} />

      {error && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error}
        </Alert>
      )}
      {!error && !rows && <Spinner label={t('common.loading')} />}
      {rows && rows.length === 0 && (
        <Card>
          <EmptyState icon={<Wallet className="h-6 w-6" />} title={t('reports.cash.empty')} />
        </Card>
      )}

      {groups.map((g) => (
        <Card key={g.kind} className="animate-fade-in overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-ink-200 bg-ink-50/60">
                <tr>
                  <th className={thClass}>{t(CASH_GROUP_LABEL[g.kind])}</th>
                  <th className={thClass}>{t('reports.cash.kind')}</th>
                  <th className={thClass}>{t('reports.cash.currency')}</th>
                  <th className={thEnd}>{t('reports.cash.balance')}</th>
                  <th className={thEnd}>{t('reports.cash.baseBalance', { currency: access.currency })}</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {g.items.map((r) => (
                  <tr
                    key={r.account_id}
                    tabIndex={0}
                    onClick={() => openAccount(r.account_id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openAccount(r.account_id);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-brand-50/40 focus:bg-brand-50/40 focus:outline-none"
                  >
                    <td className={tdClass}>
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span dir="auto" className="font-medium text-ink-900">{r.name}</span>
                        <span dir="ltr" className="font-mono text-xs text-ink-500">{r.code}</span>
                        {!r.is_active && <Badge tone="neutral">{t('reports.site.inactive')}</Badge>}
                      </p>
                      {r.kind === 'custody' && (
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-600">
                          <span className="inline-flex items-center gap-1">
                            <HardHat className="h-3.5 w-3.5" />
                            <span dir="auto">{r.engineer_name ?? '—'}</span>
                          </span>
                          {r.custody_position && CUSTODY_LABEL[r.custody_position] && (
                            <Badge tone={CUSTODY_TONE[r.custody_position] ?? 'neutral'}>{t(CUSTODY_LABEL[r.custody_position])}</Badge>
                          )}
                        </p>
                      )}
                    </td>
                    <td className={tdClass}>{t(`cash.kind.${r.kind}`)}</td>
                    <td className={tdClass}><span dir="ltr">{r.currency}</span></td>
                    <td className={tdEnd}><Amount value={r.balance} currency={r.currency} /></td>
                    <td className={tdEnd}><Amount value={r.base_balance} currency={access.currency} /></td>
                    <td className="px-2 text-ink-400"><ChevronRight className="h-4 w-4 rtl:-scale-x-100" /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-ink-200 bg-ink-50/60">
                <tr>
                  <td colSpan={4} className={`${tdClass} font-semibold text-ink-900`}>{t('reports.cash.groupTotal', { group: t(CASH_GROUP_LABEL[g.kind]) })}</td>
                  <td className={tdEnd}>{g.total === null ? '—' : <Amount value={g.total} currency={access.currency} strong />}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
}
