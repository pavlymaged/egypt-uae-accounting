import { CalendarRange, Plus, ReceiptText, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../components/ui/Feedback';
import { SelectInput, TextInput } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/dates';
import { matchesQuery } from '../../lib/search';
import { supabase } from '../../lib/supabase';
import { ListToolbar } from '../books/ListToolbar';
import { EntryActions, EntryStatusBadge } from '../books/entries/EntryActions';
import { EntryStatusChips, ReturnNote, statusCounts, type StatusFilter } from '../books/entries/EntryListParts';
import { BALANCE_COLUMNS, money, type BalanceAccount } from '../books/transfers/transfers';
import { OneItemBar } from '../work/OneItemBar';
import { ServiceFeeForm } from './ServiceFeeForm';
import { BASE, monthsLabel, SERVICE_FEE_COLUMNS, type ClientCompany, type ServiceFeeReceipt } from './thalatha';

interface Data {
  rows: ServiceFeeReceipt[];
  accounts: BalanceAccount[];
  companies: ClientCompany[];
}

type Notice = { tone: 'success' | 'error'; text: string };

export function ServiceFeesView({ thalathaId, today }: { thalathaId: string; today: string }) {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [form, setForm] = useState<{ entry: ServiceFeeReceipt | null; company: string | null } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const company = params.get('company') ?? '';
  // My Work opens one item here: the list then shows just that item.
  const entryId = params.get('entry') ?? '';

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    Promise.all([
      supabase
        .from('service_fee_receipts_list')
        .select(SERVICE_FEE_COLUMNS)
        .eq('company_id', thalathaId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('cash_account_balances').select(BALANCE_COLUMNS).eq('company_id', thalathaId).order('name'),
      supabase.from('companies').select('id, code, name').eq('is_internal', false).order('code'),
    ]).then(([rows, accounts, companies]) => {
      if (cancelled) return;
      if (rows.error || accounts.error || companies.error) return setFailed(true);
      if (!Array.isArray(rows.data) || !Array.isArray(accounts.data) || !Array.isArray(companies.data)) return setFailed(true);
      setData({
        rows: rows.data as unknown as ServiceFeeReceipt[],
        accounts: accounts.data as unknown as BalanceAccount[],
        companies: companies.data as ClientCompany[],
      });
    });
    return () => {
      cancelled = true;
    };
  }, [thalathaId, attempt]);

  const recordFor = params.get('record');
  useEffect(() => {
    if (!recordFor || !data) return;
    setForm({ entry: null, company: recordFor });
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('record');
        return next;
      },
      { replace: true },
    );
  }, [recordFor, data, setParams]);

  const setCompany = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('company', id);
        else next.delete('company');
        return next;
      },
      { replace: true },
    );

  const scoped = useMemo(
    () => (data?.rows ?? []).filter((r) => (!entryId || r.entry_id === entryId) && (!company || r.client_company_id === company) && (!from || r.entry_date >= from) && (!to || r.entry_date <= to)),
    [data, entryId, company, from, to],
  );
  const counts = useMemo(() => statusCounts(scoped), [scoped]);
  const visible = useMemo(
    () =>
      scoped.filter(
        (r) =>
          (status === 'all' || r.status === status) &&
          matchesQuery(query, [r.client_company_code, r.client_company_name, r.account_name, r.notes, r.amount, r.entry_date, ...(r.months ?? [])]),
      ),
    [scoped, query, status],
  );

  const refresh = () => setAttempt((a) => a + 1);
  const done = (text: string) => {
    setNotice({ tone: 'success', text });
    setForm(null);
    refresh();
  };
  const refused = (text: string) => {
    setNotice({ tone: 'error', text });
    refresh();
  };

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={refresh}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!data) return <Spinner label={t('common.loading')} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{t('serviceFees.intro')}</p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ entry: null, company: company || null })}>{t('serviceFees.add')}</Button>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      {entryId && <OneItemBar />}
      {!entryId && <EntryStatusChips value={status} counts={counts} onChange={setStatus} />}

      <Card>
        {!entryId && (
          <ListToolbar query={query} onQuery={setQuery} placeholder={t('serviceFees.search')}>
            <SelectInput aria-label={t('serviceFees.field.company')} value={company} onChange={(e) => setCompany(e.target.value)} className="w-52">
              <option value="">{t('serviceFees.allCompanies')}</option>
              {data.companies.map((c) => (
                <option key={c.id} value={c.id}>{`${c.code} - ${c.name}`}</option>
              ))}
            </SelectInput>
            <TextInput aria-label={t('thalatha.dateFrom')} title={t('thalatha.dateFrom')} type="date" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            <TextInput aria-label={t('thalatha.dateTo')} title={t('thalatha.dateTo')} type="date" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </ListToolbar>
        )}

        {visible.length === 0 ? (
          <EmptyState icon={<ReceiptText className="h-6 w-6" />} title={entryId ? t('books.notFound') : data.rows.length === 0 ? t('serviceFees.empty') : t('books.noMatch')}>
            {!entryId && data.rows.length === 0 && <p className="text-sm text-ink-500">{t('serviceFees.emptyHint')}</p>}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-ink-100">
            {visible.map((r) => (
              <li key={r.entry_id} className="transition-colors hover:bg-brand-50/30">
                <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                  <div className="grid min-w-0 flex-1 gap-x-6 gap-y-2 sm:grid-cols-[8rem_1fr_auto]">
                    <div className="space-y-1">
                      <p className="text-sm font-medium tabular-nums text-ink-900">{formatDate(r.entry_date, lang)}</p>
                      <EntryStatusBadge status={r.status} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-medium text-ink-900">
                        <span className="me-2 font-mono text-xs text-ink-500">{r.client_company_code}</span>
                        <span dir="auto">{r.client_company_name}</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-sm text-ink-700">
                          <CalendarRange className="h-4 w-4 text-ink-400" />
                          <span dir="ltr">{monthsLabel(r.months, t('serviceFees.monthsTo'))}</span>
                        </span>
                        {r.confirm_duplicate_month && (
                          <Badge tone="warning">
                            <ShieldCheck className="me-1 inline h-3.5 w-3.5" />
                            {t('serviceFees.confirmedBadge')}
                          </Badge>
                        )}
                      </div>
                      <p dir="auto" className="truncate text-sm text-ink-600">{`${t('officeIncome.into')} ${r.account_name}`}</p>
                    </div>
                    <div className="space-y-0.5 sm:text-end">
                      <p dir="ltr" className="text-base font-semibold tabular-nums text-ink-900 rtl:text-end">{money(r.amount, r.currency)}</p>
                      {r.currency !== BASE && <p dir="ltr" className="text-xs tabular-nums text-ink-500 rtl:text-end">{`= ${money(r.base_amount, BASE)}`}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 lg:justify-end">
                    <EntryActions entry={r} kind="serviceFee" onEdit={() => setForm({ entry: r, company: null })} onDone={done} onError={refused} />
                  </div>
                </div>
                {r.status === 'rejected' && r.reject_comment && <ReturnNote comment={r.reject_comment} />}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ServiceFeeForm
        open={!!form}
        thalathaId={thalathaId}
        entry={form?.entry ?? null}
        presetCompany={form?.company ?? null}
        companies={data.companies}
        accounts={data.accounts}
        today={today}
        onClose={() => setForm(null)}
        onChanged={refresh}
        onDone={done}
      />
    </div>
  );
}
