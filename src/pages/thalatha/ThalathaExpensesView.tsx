import { Plus, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../components/ui/Feedback';
import { SelectInput } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/dates';
import { matchesQuery } from '../../lib/search';
import { supabase } from '../../lib/supabase';
import { ListToolbar } from '../books/ListToolbar';
import { EntryActions, EntryStatusBadge } from '../books/entries/EntryActions';
import { EntryStatusChips, ReturnNote, statusCounts, type StatusFilter } from '../books/entries/EntryListParts';
import { BALANCE_COLUMNS, money, type BalanceAccount } from '../books/transfers/transfers';
import { OneItemBar } from '../work/OneItemBar';
import { ThalathaExpenseForm } from './ThalathaExpenseForm';
import { BASE, CATEGORY_COLUMNS, categoryName, EXPENSE_COLUMNS, type ExpenseCategory, type ThalathaExpense } from './thalatha';

interface Data {
  rows: ThalathaExpense[];
  accounts: BalanceAccount[];
  categories: ExpenseCategory[];
}

type Notice = { tone: 'success' | 'error'; text: string };

export function ThalathaExpensesView({ thalathaId, today }: { thalathaId: string; today: string }) {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('');
  const [form, setForm] = useState<{ entry: ThalathaExpense | null } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // My Work opens one item here: the list then shows just that item.
  const entryId = params.get('entry') ?? '';

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    Promise.all([
      supabase
        .from('thalatha_expenses_list')
        .select(EXPENSE_COLUMNS)
        .eq('company_id', thalathaId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('cash_account_balances').select(BALANCE_COLUMNS).eq('company_id', thalathaId).order('name'),
      supabase.from('thalatha_expense_categories').select(CATEGORY_COLUMNS).order('sort_no'),
    ]).then(([rows, accounts, categories]) => {
      if (cancelled) return;
      if (rows.error || accounts.error || categories.error) return setFailed(true);
      if (!Array.isArray(rows.data) || !Array.isArray(accounts.data) || !Array.isArray(categories.data)) return setFailed(true);
      setData({
        rows: rows.data as unknown as ThalathaExpense[],
        accounts: accounts.data as unknown as BalanceAccount[],
        categories: categories.data as ExpenseCategory[],
      });
    });
    return () => {
      cancelled = true;
    };
  }, [thalathaId, attempt]);

  const scoped = useMemo(() => (data?.rows ?? []).filter((r) => (!entryId || r.entry_id === entryId) && (!category || r.category_code === category)), [data, entryId, category]);
  const counts = useMemo(() => statusCounts(scoped), [scoped]);
  const visible = useMemo(
    () =>
      scoped.filter(
        (r) =>
          (status === 'all' || r.status === status) &&
          matchesQuery(query, [r.category_name, r.category_name_ar, r.description, r.account_name, r.notes, r.amount, r.entry_date]),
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
        <p className="max-w-2xl text-sm leading-relaxed text-ink-600">{t('thalathaExpenses.intro')}</p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ entry: null })}>{t('thalathaExpenses.add')}</Button>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      {entryId && <OneItemBar />}
      {!entryId && <EntryStatusChips value={status} counts={counts} onChange={setStatus} />}

      <Card>
        {!entryId && (
          <ListToolbar query={query} onQuery={setQuery} placeholder={t('thalathaExpenses.search')}>
            <SelectInput aria-label={t('thalathaExpenses.field.category')} value={category} onChange={(e) => setCategory(e.target.value)} className="w-56">
              <option value="">{t('thalathaExpenses.allCategories')}</option>
              {data.categories.map((c) => (
                <option key={c.code} value={c.code}>{categoryName(lang, c.name_en, c.name_ar)}</option>
              ))}
            </SelectInput>
          </ListToolbar>
        )}

        {visible.length === 0 ? (
          <EmptyState icon={<Wallet className="h-6 w-6" />} title={entryId ? t('books.notFound') : data.rows.length === 0 ? t('thalathaExpenses.empty') : t('books.noMatch')}>
            {!entryId && data.rows.length === 0 && <p className="text-sm text-ink-500">{t('thalathaExpenses.emptyHint')}</p>}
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
                      <Badge tone="gold">{categoryName(lang, r.category_name, r.category_name_ar)}</Badge>
                      <p dir="auto" className="text-sm font-medium text-ink-900">{r.description}</p>
                      <p dir="auto" className="truncate text-sm text-ink-600">{`${t('distributions.from')} ${r.account_name}`}</p>
                    </div>
                    <div className="space-y-0.5 sm:text-end">
                      <p dir="ltr" className="text-base font-semibold tabular-nums text-ink-900 rtl:text-end">{money(r.amount, r.currency)}</p>
                      {r.currency !== BASE && <p dir="ltr" className="text-xs tabular-nums text-ink-500 rtl:text-end">{`= ${money(r.base_amount, BASE)}`}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 lg:justify-end">
                    <EntryActions entry={r} kind="thalathaExpense" onEdit={() => setForm({ entry: r })} onDone={done} onError={refused} />
                  </div>
                </div>
                {r.status === 'rejected' && r.reject_comment && <ReturnNote comment={r.reject_comment} />}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ThalathaExpenseForm
        open={!!form}
        thalathaId={thalathaId}
        entry={form?.entry ?? null}
        categories={data.categories}
        accounts={data.accounts}
        today={today}
        onClose={() => setForm(null)}
        onChanged={refresh}
        onDone={done}
      />
    </div>
  );
}
