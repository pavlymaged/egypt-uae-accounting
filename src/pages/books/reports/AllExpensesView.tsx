import { ExternalLink, RotateCcw, ShoppingCart, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner, type BadgeTone } from '../../../components/ui/Feedback';
import { SelectInput } from '../../../components/ui/Field';
import { useI18n } from '../../../i18n/I18nProvider';
import { formatDate } from '../../../lib/dates';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, type BooksAccess } from '../books';
import { sumText } from '../entries/entries';
import type { ItemCode } from '../expenses/expenses';
import { ItemCodePicker } from '../expenses/ItemCodePicker';
import { money } from '../transfers/transfers';
import { safeWebLink } from '../vendorPayments/vendorPayments';
import { Amount, DateFilter, FilterField, ProjectFilter, ReportIntro } from './ReportParts';
import { ExportButton } from './ReportExport';
import {
  BASIS_LABEL,
  EXPENSE_BASES,
  EXPENSE_GROUPS,
  EXPENSE_LINE_COLUMNS,
  EXPENSE_TOTAL_COLUMNS,
  GROUP_LABEL,
  SOURCE_LABEL,
  tdClass,
  tdEnd,
  thClass,
  thEnd,
  type ExpenseBasis,
  type ExpenseGroup,
  type ExpenseLineRow,
  type ExpenseTotalRow,
  type ProjectChoice,
} from './reports';

interface Filters {
  basis: ExpenseBasis;
  project: string;
  category: string;
  item: string;
  from: string;
  to: string;
  account: string;
  vendor: string;
}

const EMPTY: Filters = { basis: 'client', project: '', category: '', item: '', from: '', to: '', account: '', vendor: '' };
const PAGE = 200;

const SOURCE_TONE: Record<string, BadgeTone> = { multiple_entry: 'brand', site_claim: 'sky', vendor_payment: 'gold' };

interface Choices {
  categories: { code: string; name_en: string; name_ar: string | null }[];
  items: ItemCode[];
  accounts: { id: string; label: string }[];
  vendors: { id: string; label: string }[];
}

export function AllExpensesView({ access, projects }: { access: BooksAccess; projects: ProjectChoice[] }) {
  const { t, lang } = useI18n();
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [group, setGroup] = useState<ExpenseGroup>('category');
  const [choices, setChoices] = useState<Choices | null>(null);
  const [lines, setLines] = useState<ExpenseLineRow[] | null>(null);
  const [totals, setTotals] = useState<ExpenseTotalRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [totalsError, setTotalsError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from('cost_centres').select('code, name_en, name_ar').order('code'),
      supabase.from('item_codes').select('code, name_en, name_ar, scope').order('code'),
      supabase.rpc('report_cash', { p_company: access.companyId }).select('account_id, name, kind, engineer_name'),
      supabase.from('cash_account_balances').select('account_id, name, kind').eq('company_id', access.companyId).order('code'),
      supabase.from('vendor_engagements_list').select('engagement_id, vendor_code, vendor_name').eq('company_id', access.companyId).order('vendor_code'),
    ]).then(([categories, items, cash, balances, vendors]) => {
      if (cancelled) return;
      const named = !cash.error && Array.isArray(cash.data);
      const accounts = (named ? cash.data : (balances.data ?? [])) as { account_id: string; name: string; kind: string; engineer_name?: string | null }[];
      setChoices({
        categories: (categories.data ?? []) as Choices['categories'],
        items: ((items.data ?? []) as ItemCode[]).map((i) => ({ ...i, code: Number(i.code) })),
        accounts: accounts.map((a) => ({
          id: a.account_id,
          label: a.kind === 'custody' && a.engineer_name ? `${a.name} · ${t('reports.expenses.engineer')}: ${a.engineer_name}` : a.name,
        })),
        vendors: ((vendors.data ?? []) as { engagement_id: string; vendor_code: string; vendor_name: string }[]).map((v) => ({
          id: v.engagement_id,
          label: `${v.vendor_code} - ${v.vendor_name}`,
        })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, t]);

  const args = useMemo(
    () => ({
      p_company: access.companyId,
      p_basis: filters.basis,
      p_project: filters.project || null,
      p_category: filters.category || null,
      p_item: filters.item ? Number(filters.item) : null,
      p_from: filters.from || null,
      p_to: filters.to || null,
      p_account: filters.account || null,
      p_vendor: filters.vendor || null,
    }),
    [access.companyId, filters],
  );

  useEffect(() => {
    let cancelled = false;
    setLines(null);
    setError(null);
    setShown(PAGE);
    supabase
      .rpc('report_all_expenses', args)
      .select(EXPENSE_LINE_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setError(dbErrorText(loadError, t));
        setLines(data as unknown as ExpenseLineRow[]);
      });
    return () => {
      cancelled = true;
    };
  }, [args, attempt, t]);

  useEffect(() => {
    let cancelled = false;
    setTotals(null);
    setTotalsError(null);
    supabase
      .rpc('report_all_expenses_totals', { ...args, p_group: group })
      .select(EXPENSE_TOTAL_COLUMNS)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError || !Array.isArray(data)) return setTotalsError(dbErrorText(loadError, t));
        setTotals(data as unknown as ExpenseTotalRow[]);
      });
    return () => {
      cancelled = true;
    };
  }, [args, group, attempt, t]);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const filtered = JSON.stringify({ ...filters, basis: 'client' }) !== JSON.stringify(EMPTY);

  const categoryName = (code: string | null, fallback: string | null) => {
    const hit = choices?.categories.find((c) => c.code === code);
    return (lang === 'ar' && hit?.name_ar) || hit?.name_en || fallback || code || '—';
  };
  const itemName = (code: number | string | null, fallback: string | null) => {
    const hit = choices?.items.find((i) => String(i.code) === String(code ?? ''));
    return (lang === 'ar' && hit?.name_ar) || hit?.name_en || fallback || '';
  };

  const groupLabel = (r: ExpenseTotalRow) => {
    if (r.group_key === null) return t('reports.expenses.noGroup');
    if (group === 'source') return SOURCE_LABEL[r.group_key] ? t(SOURCE_LABEL[r.group_key]) : (r.group_label ?? r.group_key);
    if (group === 'category') return `${r.group_key} - ${categoryName(r.group_key, r.group_label)}`;
    if (group === 'item') return `${r.group_key} - ${itemName(r.group_key, r.group_label)}`;
    return r.group_label && r.group_label !== r.group_key ? `${r.group_key} - ${r.group_label}` : r.group_key;
  };

  const grand = totals ? sumText(totals.map((r) => r.base_total)) : null;
  const grandCount = totals ? totals.reduce((n, r) => n + Number(r.line_count), 0) : 0;

  return (
    <div className="space-y-4">
      <ReportIntro
        text={t('reports.expenses.intro', { currency: access.currency })}
        actions={
          <ExportButton
            report="all_expenses"
            params={{ basis: filters.basis, project: filters.project, category: filters.category, item: filters.item, from: filters.from, to: filters.to, account: filters.account, vendor: filters.vendor }}
          />
        }
      />

      <div role="radiogroup" aria-label={t('reports.expenses.basis')} className="inline-flex flex-wrap gap-1 rounded-xl border border-ink-200 bg-white p-1 shadow-sm">
        {EXPENSE_BASES.map((b) => (
          <button
            key={b}
            type="button"
            role="radio"
            aria-checked={filters.basis === b}
            onClick={() => set('basis', b)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              filters.basis === b ? 'bg-ink-900 text-white shadow-sm' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900'
            }`}
          >
            {t(BASIS_LABEL[b])}
          </button>
        ))}
      </div>

      <Card className="p-4">
        {!choices ? (
          <Spinner label={t('common.loading')} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <ProjectFilter projects={projects} value={filters.project} onChange={(v) => set('project', v)} />
            <FilterField label={t('reports.filter.category')}>
              <SelectInput value={filters.category} onChange={(e) => set('category', e.target.value)}>
                <option value="">{t('reports.filter.allCategories')}</option>
                {choices.categories.map((c) => (
                  <option key={c.code} value={c.code}>{`${c.code} - ${(lang === 'ar' && c.name_ar) || c.name_en}`}</option>
                ))}
              </SelectInput>
            </FilterField>
            <FilterField label={t('reports.filter.item')}>
              <div className="flex items-center gap-1 normal-case tracking-normal">
                <div className="min-w-0 flex-1">
                  <ItemCodePicker value={filters.item} items={choices.items} onChange={(code) => set('item', code)} aria-label={t('reports.filter.item')} />
                </div>
                {filters.item && (
                  <button type="button" onClick={() => set('item', '')} aria-label={t('reports.filter.clearItem')} className="rounded-lg p-2 text-ink-500 hover:bg-ink-100 hover:text-ink-800">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </FilterField>
            <FilterField label={t('reports.filter.account')}>
              <SelectInput value={filters.account} onChange={(e) => set('account', e.target.value)}>
                <option value="">{t('reports.filter.allAccounts')}</option>
                {choices.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.label}</option>
                ))}
              </SelectInput>
            </FilterField>
            <FilterField label={t('reports.filter.vendor')}>
              <SelectInput value={filters.vendor} onChange={(e) => set('vendor', e.target.value)}>
                <option value="">{t('reports.filter.allVendors')}</option>
                {choices.vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}</option>
                ))}
              </SelectInput>
            </FilterField>
            <DateFilter label={t('payments.from')} value={filters.from} onChange={(v) => set('from', v)} />
            <DateFilter label={t('payments.to')} value={filters.to} onChange={(v) => set('to', v)} />
            <div className="flex items-end">
              {filtered && (
                <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setFilters({ ...EMPTY, basis: filters.basis })}>
                  {t('reports.filter.reset')}
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>

      {(error || totalsError) && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error ?? totalsError}
        </Alert>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-ink-900">{t('reports.expenses.totals')}</p>
          <div className="inline-flex flex-wrap gap-1 rounded-lg bg-ink-100 p-1">
            {EXPENSE_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={group === g}
                onClick={() => setGroup(g)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${group === g ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-600 hover:text-ink-900'}`}
              >
                {t(GROUP_LABEL[g])}
              </button>
            ))}
          </div>
        </div>
        {!totals && !totalsError && <Spinner label={t('common.loading')} />}
        {totals && (
          <table className="w-full">
            <thead className="bg-ink-50/60">
              <tr>
                <th className={thClass}>{t(GROUP_LABEL[group])}</th>
                <th className={thEnd}>{t('reports.expenses.lineCount')}</th>
                <th className={thEnd}>{t('reports.expenses.baseTotal', { currency: access.currency })}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {totals.length === 0 && (
                <tr>
                  <td colSpan={3} className={`${tdClass} text-center text-ink-500`}>{t('reports.expenses.empty')}</td>
                </tr>
              )}
              {totals.map((r) => (
                <tr key={r.group_key ?? '-'}>
                  <td className={tdClass}><span dir="auto">{groupLabel(r)}</span></td>
                  <td className={`${tdEnd} tabular-nums text-ink-700`}>{r.line_count}</td>
                  <td className={tdEnd}><Amount value={r.base_total} currency={access.currency} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-ink-200 bg-ink-50/60">
              <tr>
                <td className={`${tdClass} font-semibold text-ink-900`}>{t('reports.grandTotal')}</td>
                <td className={`${tdEnd} font-semibold tabular-nums text-ink-900`}>{grandCount}</td>
                <td className={tdEnd}>{grand === null ? '—' : <Amount value={grand} currency={access.currency} strong />}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <p className="border-b border-ink-200 p-4 text-sm font-semibold text-ink-900">
          {t('reports.expenses.lines')}
          {lines && <span className="ms-2 font-normal text-ink-500">({lines.length})</span>}
        </p>
        {!lines && !error && <Spinner label={t('common.loading')} />}
        {lines && lines.length === 0 && <EmptyState icon={<ShoppingCart className="h-6 w-6" />} title={t('reports.expenses.empty')} />}
        {lines && lines.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1200px]">
                <thead className="bg-ink-50/60">
                  <tr>
                    <th className={thClass}>{t('reports.col.date')}</th>
                    <th className={thClass}>{t('reports.col.project')}</th>
                    <th className={thClass}>{t('reports.col.category')}</th>
                    <th className={thClass}>{t('reports.col.item')}</th>
                    <th className={thClass}>{t('reports.col.vendor')}</th>
                    <th className={thClass}>{t('reports.col.account')}</th>
                    <th className={thClass}>{t('reports.col.description')}</th>
                    <th className={thEnd}>{t('reports.col.amount')}</th>
                    <th className={thEnd}>{t('reports.col.base', { currency: access.currency })}</th>
                    <th className={thClass}>{t('reports.col.source')}</th>
                    <th className={thClass}>{t('reports.col.receipt')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {lines.slice(0, shown).map((r) => {
                    const receipt = safeWebLink(r.receipt_link);
                    return (
                      <tr key={`${r.source}-${r.entry_id}-${r.line_no}`} className={r.is_return ? 'bg-red-50/60' : 'transition-colors hover:bg-brand-50/30'}>
                        <td className={`${tdClass} whitespace-nowrap`}>{formatDate(r.line_date, lang)}</td>
                        <td className={tdClass}>
                          {r.project_code ? (
                            <span className="block">
                              <span dir="ltr" className="font-mono text-xs font-semibold text-brand-700">{r.project_code}</span>
                              <span dir="auto" className="block text-ink-800">{r.project_name}</span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className={tdClass}><span dir="auto">{r.category ? `${r.category} - ${categoryName(r.category, r.category_name)}` : '—'}</span></td>
                        <td className={tdClass}>
                          {r.item_code !== null ? (
                            <span dir="auto">
                              <span dir="ltr" className="font-mono text-xs font-semibold text-ink-600">{r.item_code}</span> {itemName(r.item_code, r.item_name)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className={tdClass}>
                          {r.vendor_code ? (
                            <span className="block">
                              <span dir="ltr" className="font-mono text-xs font-semibold text-gold-800">{r.vendor_code}</span>
                              <span dir="auto" className="block">{r.vendor_name}</span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className={tdClass}><span dir="auto">{r.account_name ?? '—'}</span></td>
                        <td className={`${tdClass} max-w-xs`}>
                          <span dir="auto" className="block break-words">{r.description || '—'}</span>
                          {r.is_return && <span className="mt-1 inline-block text-xs font-semibold text-red-700">{t('reports.expenses.return')}</span>}
                        </td>
                        <td className={tdEnd}>
                          {r.is_return ? (
                            <span dir="ltr" className="whitespace-nowrap font-medium tabular-nums text-red-700">{money(r.amount, r.currency)}</span>
                          ) : (
                            <Amount value={r.amount} currency={r.currency} />
                          )}
                        </td>
                        <td className={tdEnd}>
                          {r.is_return ? (
                            <span dir="ltr" className="whitespace-nowrap font-medium tabular-nums text-red-700">{money(r.base_amount, access.currency)}</span>
                          ) : (
                            <Amount value={r.base_amount} currency={access.currency} />
                          )}
                        </td>
                        <td className={tdClass}>
                          <Badge tone={SOURCE_TONE[r.source] ?? 'neutral'}>{SOURCE_LABEL[r.source] ? t(SOURCE_LABEL[r.source]) : r.source}</Badge>
                        </td>
                        <td className={tdClass}>
                          {receipt ? (
                            <a href={receipt} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                              <ExternalLink className="h-3.5 w-3.5" />
                              {t('reports.col.open')}
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {lines.length > shown && (
              <div className="border-t border-ink-100 p-4 text-center">
                <Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>
                  {t('reports.showMore', { count: lines.length - shown })}
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
