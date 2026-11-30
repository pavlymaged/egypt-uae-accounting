import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Minus, Scale, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Alert, Card, Spinner } from '../../components/ui/Feedback';
import { TextInput } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import { formatMonth } from '../../lib/dates';
import { supabase } from '../../lib/supabase';
import { dbErrorText } from '../books/books';
import { isZeroText } from '../books/entries/entries';
import { isNegativeText, money } from '../books/transfers/transfers';
import { DrillDown, type Drill, type DrillKind } from './DrillDown';
import { BASE, MONTH_PATTERN, monthEnd, shiftMonth } from './thalatha';

interface Dashboard {
  month_start: string;
  month_revenue: string;
  month_expenses: string;
  month_net: string;
  ytd_revenue: string;
  ytd_expenses: string;
  ytd_net: string;
  prev_month_net: string;
  growth_percent: string | null;
  active_clients: number;
  total_clients: number;
}

const COLUMNS = [
  'month_start',
  'month_revenue:month_revenue::text',
  'month_expenses:month_expenses::text',
  'month_net:month_net::text',
  'ytd_revenue:ytd_revenue::text',
  'ytd_expenses:ytd_expenses::text',
  'ytd_net:ytd_net::text',
  'prev_month_net:prev_month_net::text',
  'growth_percent:growth_percent::text',
  'active_clients',
  'total_clients',
].join(', ');

type Tone = 'brand' | 'red' | 'net';

function FigureButton({ label, value, tone, onClick }: { label: string; value: string; tone: Tone; onClick: () => void }) {
  const color =
    tone === 'net' ? (isNegativeText(value) ? 'text-red-700' : 'text-ink-900') : tone === 'red' ? 'text-red-700' : 'text-emerald-700';
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full rounded-lg px-3 py-2 text-start transition-colors hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      <span className="block text-xs font-medium uppercase tracking-wide text-ink-500">{label}</span>
      <span dir="ltr" className={`mt-1 block text-xl font-semibold tabular-nums rtl:text-end ${color} group-hover:underline group-hover:decoration-dotted group-hover:underline-offset-4`}>
        {money(value, BASE)}
      </span>
    </button>
  );
}

function StatCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center gap-2 px-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">{icon}</span>
        <h3 className="font-semibold text-ink-900">{title}</h3>
      </div>
      {children}
    </Card>
  );
}

export function DashboardView({ today }: { today: string }) {
  const { t, lang } = useI18n();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [drill, setDrill] = useState<Drill | null>(null);

  useEffect(() => {
    if (!MONTH_PATTERN.test(month)) return;
    let cancelled = false;
    setData(null);
    setError(null);
    setDrill(null);
    supabase
      .rpc('thalatha_dashboard', { p_month: `${month}-01` })
      .select(COLUMNS)
      .then(({ data: rows, error: loadError }) => {
        if (cancelled) return;
        const row = Array.isArray(rows) ? (rows[0] as unknown as Dashboard | undefined) : undefined;
        if (loadError || !row) return setError(loadError ? dbErrorText(loadError, t) : t('common.loadFailed'));
        setData(row);
      });
    return () => {
      cancelled = true;
    };
  }, [month, attempt, t]);

  const open = (kind: DrillKind, ytd: boolean, label: string) =>
    setDrill({
      kind,
      from: ytd ? `${month.slice(0, 4)}-01-01` : `${month}-01`,
      to: monthEnd(month),
      title: `${label} · ${ytd ? t('thalatha.dash.ytd') : t('thalatha.dash.thisMonth')}`,
    });

  const growth = data?.growth_percent ?? null;
  const growthDown = growth !== null && isNegativeText(growth);
  const growthFlat = growth !== null && isZeroText(growth);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" aria-label={t('thalatha.dash.prevMonth')} onClick={() => setMonth((m) => shiftMonth(m, -1))} icon={<ChevronLeft className="h-4 w-4 rtl:rotate-180" />} />
        <TextInput aria-label={t('thalatha.dash.month')} type="month" dir="ltr" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-44" />
        <Button variant="secondary" aria-label={t('thalatha.dash.nextMonth')} onClick={() => setMonth((m) => shiftMonth(m, 1))} icon={<ChevronRight className="h-4 w-4 rtl:rotate-180" />} />
        {month !== today.slice(0, 7) && (
          <Button variant="ghost" onClick={() => setMonth(today.slice(0, 7))}>{t('thalatha.dash.thisMonthButton')}</Button>
        )}
        <span className="ms-auto text-sm text-ink-500">{t('thalatha.dash.reportedIn', { month: formatMonth(month, lang), currency: BASE })}</span>
      </div>

      {error && (
        <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
          {error}
        </Alert>
      )}
      {!error && !data && <Spinner label={t('common.loading')} />}

      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <StatCard icon={<TrendingUp className="h-4 w-4" />} title={t('thalatha.dash.revenue')}>
              <div className="grid grid-cols-2 gap-1">
                <FigureButton label={t('thalatha.dash.thisMonth')} value={data.month_revenue} tone="brand" onClick={() => open('revenue', false, t('thalatha.dash.revenue'))} />
                <FigureButton label={t('thalatha.dash.ytd')} value={data.ytd_revenue} tone="brand" onClick={() => open('revenue', true, t('thalatha.dash.revenue'))} />
              </div>
            </StatCard>
            <StatCard icon={<TrendingDown className="h-4 w-4" />} title={t('thalatha.dash.expenses')}>
              <div className="grid grid-cols-2 gap-1">
                <FigureButton label={t('thalatha.dash.thisMonth')} value={data.month_expenses} tone="red" onClick={() => open('expenses', false, t('thalatha.dash.expenses'))} />
                <FigureButton label={t('thalatha.dash.ytd')} value={data.ytd_expenses} tone="red" onClick={() => open('expenses', true, t('thalatha.dash.expenses'))} />
              </div>
            </StatCard>
            <StatCard icon={<Scale className="h-4 w-4" />} title={t('thalatha.dash.net')}>
              <div className="grid grid-cols-2 gap-1">
                <FigureButton label={t('thalatha.dash.thisMonth')} value={data.month_net} tone="net" onClick={() => open('all', false, t('thalatha.dash.net'))} />
                <FigureButton label={t('thalatha.dash.ytd')} value={data.ytd_net} tone="net" onClick={() => open('all', true, t('thalatha.dash.net'))} />
              </div>
            </StatCard>
            <StatCard icon={growthDown ? <ArrowDownRight className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />} title={t('thalatha.dash.growth')}>
              <div className="px-3 py-2">
                {growth === null ? (
                  <p className="text-xl font-semibold text-ink-500">{t('thalatha.dash.na')}</p>
                ) : (
                  <p dir="ltr" className={`inline-flex items-center gap-1.5 text-xl font-semibold tabular-nums ${growthFlat ? 'text-ink-700' : growthDown ? 'text-red-700' : 'text-emerald-700'}`}>
                    {growthFlat ? <Minus className="h-5 w-5" /> : growthDown ? <ArrowDownRight className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
                    {`${growth}%`}
                  </p>
                )}
                <p className="mt-2 text-sm text-ink-600">
                  {t('thalatha.dash.lastMonthNet')} <span dir="ltr" className="font-medium tabular-nums text-ink-900">{money(data.prev_month_net, BASE)}</span>
                </p>
              </div>
            </StatCard>
            <StatCard icon={<Users className="h-4 w-4" />} title={t('thalatha.dash.clients')}>
              <p className="px-3 py-2 text-xl font-semibold tabular-nums text-ink-900">
                {t('thalatha.dash.activeOf', { active: data.active_clients, total: data.total_clients })}
              </p>
            </StatCard>
          </div>
          <p className="text-xs text-ink-500">{t('thalatha.dash.clickHint')}</p>
          {drill && <DrillDown drill={drill} onClose={() => setDrill(null)} />}
        </>
      )}
    </div>
  );
}
