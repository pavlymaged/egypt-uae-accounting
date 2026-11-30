import { HandCoins, Plus, Scale } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { SelectInput } from '../../../components/ui/Field';
import { ScreenErrorBoundary } from '../../../components/ui/ScreenErrorBoundary';
import { useI18n } from '../../../i18n/I18nProvider';
import { matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import type { Currency } from '../../../types';
import type { BooksAccess } from '../books';
import { ListToolbar } from '../ListToolbar';
import { isNegativeText, money } from '../transfers/transfers';
import { VENDOR_BALANCE_COLUMNS, type VendorBalance } from './vendorPayments';

export type VendorPaymentsHref = (engagementId: string, startNew?: boolean) => string;

interface Props {
  access: BooksAccess;
  paymentsHref: VendorPaymentsHref;
}

export function VendorBalancesPanel(props: Props) {
  return (
    <ScreenErrorBoundary>
      <VendorBalancesView {...props} />
    </ScreenErrorBoundary>
  );
}

function VendorBalancesView({ access, paymentsHref }: Props) {
  const { t } = useI18n();
  const [rows, setRows] = useState<VendorBalance[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [project, setProject] = useState('');
  const [profession, setProfession] = useState('');
  const [currency, setCurrency] = useState('');

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    supabase
      .from('vendor_balances')
      .select(VENDOR_BALANCE_COLUMNS)
      .eq('company_id', access.companyId)
      .order('project_code')
      .order('vendor_code')
      .order('currency')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !Array.isArray(data)) return setFailed(true);
        setRows(data as unknown as VendorBalance[]);
      });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt]);

  const choices = useMemo(() => {
    const projects = new Map<string, string>();
    const professions = new Map<string, string>();
    const currencies = new Set<Currency>();
    for (const r of rows ?? []) {
      projects.set(r.project_id, `${r.project_code} - ${r.project_name}`);
      professions.set(String(r.profession), `${r.profession} - ${r.profession_name || r.profession}`);
      currencies.add(r.currency);
    }
    return { projects: [...projects.entries()], professions: [...professions.entries()], currencies: [...currencies].sort() };
  }, [rows]);

  const visible = useMemo(
    () =>
      (rows ?? []).filter(
        (r) =>
          (!project || r.project_id === project) &&
          (!profession || String(r.profession) === profession) &&
          (!currency || r.currency === currency) &&
          matchesQuery(query, [r.vendor_code, r.vendor_name]),
      ),
    [rows, project, profession, currency, query],
  );

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!rows) return <Spinner label={t('common.loading')} />;

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{t('vendorBalances.intro')}</p>
      <Card>
        <ListToolbar query={query} onQuery={setQuery} placeholder={t('vendorBalances.search')}>
          <SelectInput aria-label={t('vendors.field.project')} value={project} onChange={(e) => setProject(e.target.value)} className="w-52">
            <option value="">{t('vendors.allProjects')}</option>
            {choices.projects.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </SelectInput>
          <SelectInput aria-label={t('vendors.field.profession')} value={profession} onChange={(e) => setProfession(e.target.value)} className="w-52">
            <option value="">{t('vendors.allProfessions')}</option>
            {choices.professions.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </SelectInput>
          <SelectInput aria-label={t('payments.field.currency')} value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-36" dir="ltr">
            <option value="">{t('vendorBalances.allCurrencies')}</option>
            {choices.currencies.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </SelectInput>
        </ListToolbar>
        {visible.length === 0 ? (
          <EmptyState icon={<Scale className="h-6 w-6" />} title={rows.length === 0 ? t('vendorBalances.empty') : t('books.noMatch')}>
            {rows.length === 0 && <p className="text-sm text-ink-500">{t('vendorBalances.emptyHint')}</p>}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-ink-100">
            {visible.map((r) => (
              <BalanceRow key={`${r.engagement_id}-${r.currency}`} row={r} canRecord={access.canRecord} paymentsHref={paymentsHref} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function BalanceRow({ row: r, canRecord, paymentsHref }: { row: VendorBalance; canRecord: boolean; paymentsHref: VendorPaymentsHref }) {
  const { t } = useI18n();
  const figures: { key: string; label: string; value: string; balance?: boolean }[] = [
    { key: 'cq', label: t('vendorBalances.col.clientQuoted'), value: r.client_quoted },
    { key: 'cp', label: t('vendorBalances.col.clientPaid'), value: r.client_paid },
    { key: 'cb', label: t('vendorBalances.col.clientBalance'), value: r.client_balance, balance: true },
    { key: 'oq', label: t('vendorBalances.col.officeQuoted'), value: r.office_quoted },
    { key: 'op', label: t('vendorBalances.col.officePaid'), value: r.office_paid },
    { key: 'vb', label: t('vendorBalances.col.vendorBalance'), value: r.vendor_balance, balance: true },
    { key: 'tc', label: t('vendorBalances.col.totalCommission'), value: r.total_commission },
    { key: 'cc', label: t('vendorBalances.col.collectedCommission'), value: r.collected_commission },
  ];
  const overpaid = isNegativeText(r.client_balance) || isNegativeText(r.vendor_balance);

  return (
    <li className="space-y-3 p-4 transition-colors hover:bg-brand-50/30">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-baseline gap-x-2 font-medium text-ink-900">
            <span dir="ltr" className="font-mono text-sm text-brand-700">{r.vendor_code}</span>
            <span dir="auto">{r.vendor_name}</span>
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-600">
            <span dir="auto">{`${r.project_code} - ${r.project_name}`}</span>
            <span dir="auto">{`${r.profession} - ${r.profession_name || r.profession}`}</span>
            <Badge tone="neutral">{r.currency}</Badge>
          </p>
          {(r.no_approved_quotation || overpaid) && (
            <div className="flex flex-wrap gap-1.5">
              {r.no_approved_quotation && <Badge tone="warning">{t('vendorPayments.badge.noQuotation')}</Badge>}
              {overpaid && <Badge tone="danger">{t('vendorBalances.overpaid')}</Badge>}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            to={paymentsHref(r.engagement_id)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <HandCoins className="h-4 w-4" />
            {t('vendorBalances.viewPayments')}
          </Link>
          {canRecord && (
            <Link
              to={paymentsHref(r.engagement_id, true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" />
              {t('vendorPayments.add')}
            </Link>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        {figures.map((f) => {
          const negative = f.balance && isNegativeText(f.value);
          return (
            <div key={f.key} className={`rounded-lg border px-3 py-2 ${negative ? 'border-red-200 bg-red-50' : f.balance ? 'border-brand-200 bg-brand-50/50' : 'border-ink-100 bg-ink-50/50'}`}>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-ink-500">{f.label}</dt>
              <dd dir="ltr" className={`text-sm font-semibold tabular-nums rtl:text-end ${negative ? 'text-red-700' : 'text-ink-900'}`}>{money(f.value, r.currency)}</dd>
              {negative && <p className="text-[11px] font-medium text-red-700">{t('vendorBalances.overpaid')}</p>}
            </div>
          );
        })}
      </dl>
    </li>
  );
}
