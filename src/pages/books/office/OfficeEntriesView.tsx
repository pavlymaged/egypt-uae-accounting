import { ChevronRight, HandCoins, PiggyBank, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { SelectInput } from '../../../components/ui/Field';
import { useI18n } from '../../../i18n/I18nProvider';
import { formatDate } from '../../../lib/dates';
import { matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import type { BooksAccess } from '../books';
import { ListToolbar } from '../ListToolbar';
import { EntryActions, EntryStatusBadge } from '../entries/EntryActions';
import { EntryStatusChips, ReturnNote, statusCounts, type StatusFilter } from '../entries/EntryListParts';
import { asCashAccount, BALANCE_COLUMNS, money, type BalanceAccount } from '../transfers/transfers';
import { ENTRY_SOURCE, INCOME_TYPE_LABEL, PARTNER_COLUMNS, type IncomeType, type OfficeEntry, type OfficeEntryMode, type Partner } from './office';
import { OfficeEntryDetail } from './OfficeEntryDetail';
import { OfficeEntryForm } from './OfficeEntryForm';

interface EntriesData {
  entries: OfficeEntry[];
  accounts: BalanceAccount[];
  partners: Partner[];
  types: IncomeType[];
}

type Notice = { tone: 'success' | 'error'; text: string };

export function OfficeEntriesView({ mode, access, today }: { mode: OfficeEntryMode; access: BooksAccess; today: string }) {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<EntriesData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState<{ entry: OfficeEntry | null } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const income = mode === 'income';

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    const source = ENTRY_SOURCE[mode];
    Promise.all([
      supabase
        .from(source.view)
        .select(source.columns)
        .eq('company_id', access.companyId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('cash_account_balances').select(BALANCE_COLUMNS).eq('company_id', access.companyId).order('name'),
      supabase.from('partners').select(PARTNER_COLUMNS).eq('company_id', access.companyId).order('name'),
      income ? supabase.from('office_income_types').select('code, name_en') : Promise.resolve({ data: [], error: null }),
    ]).then(([entries, accounts, partners, types]) => {
      if (cancelled) return;
      if (entries.error || accounts.error || partners.error || types.error) return setFailed(true);
      if (!Array.isArray(entries.data) || !Array.isArray(accounts.data) || !Array.isArray(partners.data) || !Array.isArray(types.data)) return setFailed(true);
      setData({
        entries: entries.data as unknown as OfficeEntry[],
        accounts: accounts.data as unknown as BalanceAccount[],
        partners: partners.data as unknown as Partner[],
        types: types.data as IncomeType[],
      });
    });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt, mode, income]);

  const counts = useMemo(() => statusCounts(data?.entries ?? []), [data]);
  const cashAccounts = useMemo(() => (data?.accounts ?? []).map(asCashAccount), [data]);
  const typeName = (code: string | undefined, fallback?: string) => (code && INCOME_TYPE_LABEL[code] ? t(INCOME_TYPE_LABEL[code]) : (fallback ?? code ?? ''));

  const filterOptions = useMemo(() => {
    if (!data) return [];
    if (income) return data.types.map((it) => ({ value: it.code, label: INCOME_TYPE_LABEL[it.code] ? t(INCOME_TYPE_LABEL[it.code]) : it.name_en }));
    return data.partners.map((p) => ({ value: p.id, label: p.name }));
  }, [data, income, t]);

  const visible = useMemo(
    () =>
      (data?.entries ?? []).filter(
        (r) =>
          (status === 'all' || r.status === status) &&
          (!filter || (income ? r.income_type === filter : r.partner_id === filter)) &&
          matchesQuery(query, [r.partner_name, r.account_name, r.account_code, r.income_type_name, r.notes, r.amount, r.entry_date]),
      ),
    [data, query, status, filter, income],
  );

  const openId = params.get('entry');
  const openEntry = data?.entries.find((r) => r.entry_id === openId) ?? null;
  const showEntry = (id: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('entry', id);
        else next.delete('entry');
        return next;
      },
      { replace: !id },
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

  const Icon = income ? PiggyBank : HandCoins;
  const noticeEl = notice && <Alert tone={notice.tone}>{notice.text}</Alert>;
  const formEl = (
    <OfficeEntryForm
      open={!!form}
      mode={mode}
      access={access}
      entry={form?.entry ?? null}
      accounts={data.accounts}
      partners={data.partners}
      types={data.types}
      today={today}
      onClose={() => setForm(null)}
      onChanged={refresh}
      onDone={done}
    />
  );
  const kind = income ? 'officeIncome' : 'distribution';

  if (openId) {
    return (
      <div className="space-y-4">
        {noticeEl}
        {openEntry ? (
          <OfficeEntryDetail
            entry={openEntry}
            mode={mode}
            access={access}
            accounts={cashAccounts}
            onBack={() => showEntry(null)}
            onEdit={() => setForm({ entry: openEntry })}
            onDone={done}
            onError={refused}
          />
        ) : (
          <EmptyState icon={<Icon className="h-6 w-6" />} title={t('books.notFound')}>
            <Button variant="secondary" onClick={() => showEntry(null)}>{income ? t('officeIncome.backToList') : t('distributions.backToList')}</Button>
          </EmptyState>
        )}
        {formEl}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{income ? t('officeIncome.intro') : t('distributions.intro')}</p>
        {access.canRecord && (
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ entry: null })}>
            {income ? t('officeIncome.add') : t('distributions.add')}
          </Button>
        )}
      </div>
      {noticeEl}

      <EntryStatusChips value={status} counts={counts} onChange={setStatus} />

      <Card>
        <ListToolbar query={query} onQuery={setQuery} placeholder={income ? t('officeIncome.search') : t('distributions.search')}>
          <SelectInput aria-label={income ? t('office.field.type') : t('office.field.partner')} value={filter} onChange={(e) => setFilter(e.target.value)} className="w-52">
            <option value="">{income ? t('officeIncome.allTypes') : t('distributions.allPartners')}</option>
            {filterOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </SelectInput>
        </ListToolbar>

        {visible.length === 0 ? (
          <EmptyState icon={<Icon className="h-6 w-6" />} title={data.entries.length === 0 ? (income ? t('officeIncome.empty') : t('distributions.empty')) : t('books.noMatch')}>
            {data.entries.length === 0 && access.canRecord && <p className="text-sm text-ink-500">{income ? t('officeIncome.emptyHint') : t('distributions.emptyHint')}</p>}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-ink-100">
            {visible.map((r) => (
              <li key={r.entry_id} className="transition-colors hover:bg-brand-50/30">
                <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                  <button
                    type="button"
                    onClick={() => showEntry(r.entry_id)}
                    className="grid min-w-0 flex-1 gap-x-6 gap-y-2 rounded-lg text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:grid-cols-[8rem_1fr_auto]"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium tabular-nums text-ink-900">{formatDate(r.entry_date, lang)}</p>
                      <EntryStatusBadge status={r.status} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      {income ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={r.income_type === 'capital' ? 'gold' : 'brand'}>{typeName(r.income_type, r.income_type_name)}</Badge>
                          {r.partner_name && <span dir="auto" className="text-sm font-medium text-ink-900">{r.partner_name}</span>}
                        </div>
                      ) : (
                        <p dir="auto" className="truncate font-medium text-ink-900">{r.partner_name}</p>
                      )}
                      <p dir="auto" className="truncate text-sm text-ink-600">{`${income ? t('officeIncome.into') : t('distributions.from')} ${r.account_name}`}</p>
                    </div>
                    <div className="space-y-0.5 sm:text-end">
                      <p dir="ltr" className="text-base font-semibold tabular-nums text-ink-900 rtl:text-end">{money(r.amount, r.currency)}</p>
                      {r.currency !== access.currency && <p dir="ltr" className="text-xs tabular-nums text-ink-500 rtl:text-end">{`= ${money(r.base_amount, access.currency)}`}</p>}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 lg:justify-end">
                    <EntryActions entry={r} kind={kind} onEdit={() => setForm({ entry: r })} onDone={done} onError={refused} />
                    <ChevronRight className="hidden h-5 w-5 shrink-0 text-ink-300 rtl:-scale-x-100 lg:block" />
                  </div>
                </div>
                {r.status === 'rejected' && r.reject_comment && <ReturnNote comment={r.reject_comment} />}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {formEl}
    </div>
  );
}
