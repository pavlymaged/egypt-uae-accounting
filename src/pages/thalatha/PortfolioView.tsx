import { Briefcase, CheckCircle2, Plus, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../components/ui/Feedback';
import { Toggle } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/dates';
import { matchesQuery } from '../../lib/search';
import { supabase } from '../../lib/supabase';
import type { CompanyStatus, Currency, ServiceModel } from '../../types';
import { ListToolbar } from '../books/ListToolbar';
import { CompanyStatusBadge, ServiceModelBadge } from '../companies/CompanyBadges';
import { dbErrorText } from '../books/books';
import { sumText } from '../books/entries/entries';
import { money } from '../books/transfers/transfers';
import { BASE } from './thalatha';

interface PortfolioRow {
  company_id: string;
  code: string;
  name: string;
  service_model: ServiceModel;
  status: CompanyStatus;
  monthly_service_fee: string | null;
  service_fee_currency: Currency | null;
  owner_name: string | null;
  owner_email: string | null;
  projects: number | null;
  paid_through: string | null;
  last_payment_date: string | null;
  current_month_paid: boolean;
  months_paid: number | null;
  collected_base: string | null;
}

const COLUMNS =
  'company_id, code, name, service_model, status, monthly_service_fee:monthly_service_fee::text, service_fee_currency, owner_name, owner_email, projects, paid_through, last_payment_date, current_month_paid, months_paid, collected_base:collected_base::text';

export function PortfolioView() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [rows, setRows] = useState<PortfolioRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [unpaidOnly, setUnpaidOnly] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    supabase
      .rpc('thalatha_portfolio')
      .select(COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        const list = data as unknown as PortfolioRow[];
        setRows([...list].sort((a, b) => String(a.code ?? '').localeCompare(String(b.code ?? ''))));
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, t]);

  const visible = useMemo(
    () =>
      (rows ?? []).filter(
        (r) => (!unpaidOnly || !r.current_month_paid) && matchesQuery(query, [r.code, r.name, r.owner_name, r.owner_email, r.service_model, r.status]),
      ),
    [rows, query, unpaidOnly],
  );
  const total = useMemo(() => sumText(visible.map((r) => r.collected_base ?? '0')), [visible]);
  const unpaidCount = useMemo(() => (rows ?? []).filter((r) => !r.current_month_paid).length, [rows]);

  const openFees = (id: string) => navigate(`/thalatha?tab=fees&company=${encodeURIComponent(id)}`);
  const recordFee = (id: string) => navigate(`/thalatha?tab=fees&record=${encodeURIComponent(id)}`);

  if (error) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
        {error}
      </Alert>
    );
  }
  if (!rows) return <Spinner label={t('common.loading')} />;

  const th = 'px-4 py-3 text-start text-xs font-medium uppercase tracking-wide text-ink-500 whitespace-nowrap';
  const thEnd = `${th} text-end`;

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{t('portfolio.intro')}</p>
      <Card>
        <ListToolbar query={query} onQuery={setQuery} placeholder={t('portfolio.search')}>
          <Toggle checked={unpaidOnly} onChange={setUnpaidOnly} label={t('portfolio.unpaidOnly', { count: unpaidCount })} />
        </ListToolbar>
        {visible.length === 0 ? (
          <EmptyState icon={<Briefcase className="h-6 w-6" />} title={rows.length === 0 ? t('portfolio.empty') : t('books.noMatch')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-sm">
              <thead className="bg-ink-50/60">
                <tr>
                  <th className={th}>{t('portfolio.col.company')}</th>
                  <th className={th}>{t('portfolio.col.model')}</th>
                  <th className={th}>{t('portfolio.col.status')}</th>
                  <th className={thEnd}>{t('portfolio.col.fee')}</th>
                  <th className={th}>{t('portfolio.col.owner')}</th>
                  <th className={thEnd}>{t('portfolio.col.projects')}</th>
                  <th className={th}>{t('portfolio.col.paidThrough')}</th>
                  <th className={th}>{t('portfolio.col.lastPayment')}</th>
                  <th className={th}>{t('portfolio.col.thisMonth')}</th>
                  <th className={thEnd}>{t('portfolio.col.monthsPaid')}</th>
                  <th className={thEnd}>{t('portfolio.col.collected', { currency: BASE })}</th>
                  <th className={th}><span className="sr-only">{t('portfolio.recordFee')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {visible.map((r) => (
                  <tr
                    key={r.company_id}
                    tabIndex={0}
                    onClick={() => openFees(r.company_id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') openFees(r.company_id);
                    }}
                    className="cursor-pointer transition-colors hover:bg-brand-50/40 focus:bg-brand-50/40 focus:outline-none"
                    title={t('portfolio.openFees')}
                  >
                    <td className="px-4 py-3">
                      <span className="me-2 font-mono text-xs text-ink-500">{r.code}</span>
                      <span dir="auto" className="font-medium text-ink-900">{r.name}</span>
                    </td>
                    <td className="px-4 py-3"><ServiceModelBadge model={r.service_model} /></td>
                    <td className="px-4 py-3"><CompanyStatusBadge status={r.status} /></td>
                    <td dir="ltr" className="whitespace-nowrap px-4 py-3 text-end tabular-nums text-ink-800 rtl:text-start">
                      {r.monthly_service_fee && r.service_fee_currency ? money(r.monthly_service_fee, r.service_fee_currency) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {r.owner_name || r.owner_email ? (
                        <>
                          <p dir="auto" className="text-ink-900">{r.owner_name ?? '—'}</p>
                          <p dir="ltr" className="text-xs text-ink-500 rtl:text-end">{r.owner_email}</p>
                        </>
                      ) : (
                        <span className="text-ink-400">{t('portfolio.noOwner')}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end tabular-nums text-ink-800">{r.projects ?? 0}</td>
                    <td dir="ltr" className="whitespace-nowrap px-4 py-3 tabular-nums text-ink-800 rtl:text-end">{r.paid_through ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-ink-800">{r.last_payment_date ? formatDate(r.last_payment_date, lang) : '—'}</td>
                    <td className="px-4 py-3">
                      {r.current_month_paid ? (
                        <Badge tone="success"><CheckCircle2 className="me-1 inline h-3.5 w-3.5" />{t('portfolio.paid')}</Badge>
                      ) : (
                        <Badge tone="danger"><XCircle className="me-1 inline h-3.5 w-3.5" />{t('portfolio.notPaid')}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end tabular-nums text-ink-800">{r.months_paid ?? 0}</td>
                    <td dir="ltr" className="whitespace-nowrap px-4 py-3 text-end font-medium tabular-nums text-ink-900 rtl:text-start">{money(r.collected_base, BASE)}</td>
                    <td className="px-4 py-3 text-end">
                      <Button
                        variant="secondary"
                        className="h-8 px-3"
                        icon={<Plus className="h-3.5 w-3.5" />}
                        onClick={(e) => {
                          e.stopPropagation();
                          recordFee(r.company_id);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        {t('portfolio.recordFee')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-ink-200 bg-ink-50/60">
                <tr>
                  <td colSpan={10} className="px-4 py-3 font-semibold text-ink-900">{t('portfolio.total', { count: visible.length })}</td>
                  <td dir="ltr" className="whitespace-nowrap px-4 py-3 text-end font-semibold tabular-nums text-ink-900 rtl:text-start">{total === null ? '—' : money(total, BASE)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
