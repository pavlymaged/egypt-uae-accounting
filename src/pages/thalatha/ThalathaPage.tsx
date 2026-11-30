import { ArrowLeftRight, Briefcase, FileText, LayoutDashboard, Landmark, ReceiptText, Tags, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert, PageHeader, Spinner } from '../../components/ui/Feedback';
import { ScreenErrorBoundary } from '../../components/ui/ScreenErrorBoundary';
import type { TranslationKey } from '../../i18n/en';
import { useI18n } from '../../i18n/I18nProvider';
import { todayIn } from '../../lib/dates';
import { supabase } from '../../lib/supabase';
import { CashAccountsPanel } from '../books/CashAccountsPanel';
import { CashReportView } from '../books/reports/CashReportView';
import { TransfersPanel } from '../books/transfers/TransfersPanel';
import { NotFoundPage } from '../NotFoundPage';
import { CategoriesView } from './CategoriesView';
import { DashboardView } from './DashboardView';
import { PortfolioView } from './PortfolioView';
import { ServiceFeesView } from './ServiceFeesView';
import { ThalathaExpensesView } from './ThalathaExpensesView';
import { useThalatha } from './ThalathaAccess';
import { isThalathaTab, TAB_LABEL, THALATHA_TABS, thalathaAccess, type ThalathaTab } from './thalatha';

const ICONS: Record<ThalathaTab, LucideIcon> = {
  dashboard: LayoutDashboard,
  fees: ReceiptText,
  expenses: Wallet,
  portfolio: Briefcase,
  accounts: Landmark,
  categories: Tags,
};

const ACCOUNT_VIEWS = ['balances', 'statements', 'transfers'] as const;
type AccountView = (typeof ACCOUNT_VIEWS)[number];
const ACCOUNT_LABEL: Record<AccountView, { label: TranslationKey; icon: LucideIcon }> = {
  balances: { label: 'thalatha.accounts.balances', icon: Landmark },
  statements: { label: 'thalatha.accounts.statements', icon: FileText },
  transfers: { label: 'thalatha.accounts.transfers', icon: ArrowLeftRight },
};

export function ThalathaPage() {
  const { t } = useI18n();
  const probe = useThalatha();

  if (probe.state === 'hidden') return <NotFoundPage />;
  if (probe.state === 'loading') return <Spinner label={t('common.loading')} />;
  if (probe.state === 'failed') {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={probe.retry}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title={t('thalatha.title')} subtitle={t('thalatha.subtitle')} />
      <ScreenErrorBoundary>
        <ThalathaScreen companyId={probe.companyId} />
      </ScreenErrorBoundary>
    </div>
  );
}

function ThalathaScreen({ companyId }: { companyId: string }) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [today, setToday] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const access = useMemo(() => thalathaAccess(companyId), [companyId]);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    supabase
      .from('companies')
      .select('time_zone')
      .eq('id', companyId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) return setFailed(true);
        setToday(todayIn(data?.time_zone ?? null));
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, attempt]);

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!today) return <Spinner label={t('common.loading')} />;

  const asked = params.get('tab');
  const tab: ThalathaTab = isThalathaTab(asked) ? asked : 'dashboard';
  const askedAccounts = params.get('view') as AccountView | null;
  const accountView: AccountView = askedAccounts && ACCOUNT_VIEWS.includes(askedAccounts) ? askedAccounts : 'balances';

  const select = (next: ThalathaTab) => setParams(new URLSearchParams({ tab: next }));
  const selectAccounts = (next: AccountView) => setParams(new URLSearchParams({ tab: 'accounts', view: next }));

  return (
    <div className="space-y-5">
      <nav aria-label={t('thalatha.title')} className="flex gap-1 overflow-x-auto rounded-xl border border-ink-200 bg-white p-1 shadow-sm">
        {THALATHA_TABS.map((v) => {
          const Icon = ICONS[v];
          const active = v === tab;
          return (
            <button
              key={v}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => select(v)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                active ? 'bg-brand-700 text-white shadow-sm' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t(TAB_LABEL[v])}
            </button>
          );
        })}
      </nav>

      <div key={tab} className="animate-fade-in">
        <ScreenErrorBoundary>
          {tab === 'dashboard' && <DashboardView today={today} />}
          {tab === 'fees' && <ServiceFeesView thalathaId={companyId} today={today} />}
          {tab === 'expenses' && <ThalathaExpensesView thalathaId={companyId} today={today} />}
          {tab === 'portfolio' && <PortfolioView />}
          {tab === 'categories' && <CategoriesView />}
          {tab === 'accounts' && (
            <div className="space-y-4">
              <div role="tablist" aria-label={t('thalatha.tab.accounts')} className="inline-flex gap-1 rounded-lg bg-ink-100 p-1">
                {ACCOUNT_VIEWS.map((v) => {
                  const { label, icon: Icon } = ACCOUNT_LABEL[v];
                  const active = v === accountView;
                  return (
                    <button
                      key={v}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectAccounts(v)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                        active ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-600 hover:text-ink-900'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {t(label)}
                    </button>
                  );
                })}
              </div>
              <div key={accountView} className="animate-fade-in">
                {accountView === 'balances' && <CashAccountsPanel access={access} />}
                {accountView === 'statements' && <CashReportView access={access} />}
                {accountView === 'transfers' && <TransfersPanel access={access} />}
              </div>
            </div>
          )}
        </ScreenErrorBoundary>
      </div>
    </div>
  );
}
