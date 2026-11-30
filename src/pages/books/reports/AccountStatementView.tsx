import { ArrowLeft, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { formatDate } from '../../../lib/dates';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, type BooksAccess } from '../books';
import { money } from '../transfers/transfers';
import { Amount, DateFilter, ReportIntro } from './ReportParts';
import { ExportButton } from './ReportExport';
import { STATEMENT_LINE_COLUMNS, tdClass, tdEnd, thClass, thEnd, type CashRow, type StatementLine } from './reports';

interface Props {
  access: BooksAccess;
  account: CashRow;
  onBack: () => void;
}

export function AccountStatementView({ access, account, onBack }: Props) {
  const { t, lang } = useI18n();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<StatementLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    supabase
      .rpc('report_account_statement', { p_company: access.companyId, p_account: account.account_id, p_from: from || null, p_to: to || null })
      .select(STATEMENT_LINE_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        const list = data as unknown as StatementLine[];
        setRows([...list].sort((a, b) => (a.kind === 'opening' ? -1 : b.kind === 'opening' ? 1 : Number(a.row_no) - Number(b.row_no))));
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, account.account_id, from, to, attempt, t]);

  const currency = account.currency;
  const lines = rows?.filter((r) => r.kind !== 'opening') ?? [];

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900">
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
        {t('reports.statement.back')}
      </button>

      <div>
        <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-ink-900">
          <span dir="auto">{account.name}</span>
          <span dir="ltr" className="font-mono text-sm font-normal text-ink-500">{account.code}</span>
        </h2>
        {account.kind === 'custody' && account.engineer_name && <p className="text-sm text-ink-600" dir="auto">{account.engineer_name}</p>}
      </div>

      <ReportIntro
        text={t('reports.statement.intro', { currency })}
        actions={<ExportButton report="account_statement" params={{ account: account.account_id, from, to }} />}
      />

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-ink-200 bg-ink-50/60">
                <tr>
                  <th className={thClass}>{t('reports.col.date')}</th>
                  <th className={thClass}>{t('reports.col.description')}</th>
                  <th className={thEnd}>{t('reports.statement.debit')}</th>
                  <th className={thEnd}>{t('reports.statement.credit')}</th>
                  <th className={thEnd}>{t('reports.statement.balance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {rows.map((r) =>
                  r.kind === 'opening' ? (
                    <tr key="opening" className="bg-brand-50/50">
                      <td className={tdClass}>{from ? formatDate(from, lang) : '—'}</td>
                      <td className={`${tdClass} font-semibold text-ink-900`}>{t('reports.statement.opening')}</td>
                      <td className={tdEnd} />
                      <td className={tdEnd} />
                      <td className={tdEnd}><Amount value={r.balance} currency={currency} strong /></td>
                    </tr>
                  ) : (
                    <tr key={r.row_no} className="transition-colors hover:bg-ink-50/60">
                      <td className={`${tdClass} whitespace-nowrap`}>{formatDate(r.journal_date, lang)}</td>
                      <td className={tdClass}>
                        <span dir="auto" className="block text-ink-900">{r.description || '—'}</span>
                        {r.memo && <span dir="auto" className="block text-xs text-ink-500">{r.memo}</span>}
                      </td>
                      <td className={tdEnd}>
                        {r.debit ? <span dir="ltr" className="whitespace-nowrap tabular-nums text-ink-900">{money(r.debit, currency)}</span> : ''}
                      </td>
                      <td className={tdEnd}>
                        {r.credit ? <span dir="ltr" className="whitespace-nowrap tabular-nums text-ink-900">{money(r.credit, currency)}</span> : ''}
                      </td>
                      <td className={tdEnd}><Amount value={r.balance} currency={currency} /></td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          {lines.length === 0 && <EmptyState icon={<FileText className="h-6 w-6" />} title={t('reports.statement.empty')} />}
        </Card>
      )}
    </div>
  );
}
