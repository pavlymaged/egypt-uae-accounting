import { BadgePercent, Briefcase, ExternalLink, Landmark, Scale, ScrollText, ShoppingCart, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Alert, EmptyState, Spinner } from '../../../components/ui/Feedback';
import { ScreenErrorBoundary } from '../../../components/ui/ScreenErrorBoundary';
import type { TranslationKey } from '../../../i18n/en';
import { useI18n } from '../../../i18n/I18nProvider';
import { todayIn } from '../../../lib/dates';
import { supabase } from '../../../lib/supabase';
import type { BooksAccess } from '../books';
import { AllExpensesView } from './AllExpensesView';
import { CashReportView } from './CashReportView';
import { ManagementFeesView } from './ManagementFeesView';
import { MoneyProofView } from './MoneyProofView';
import { ReportExportProvider } from './ReportExport';
import { isNotFound, REPORT_VIEWS, type ProjectChoice, type ReportView } from './reports';
import { SiteSheetView } from './SiteSheetView';
import { VendorCommissionView } from './VendorCommissionView';

const META: Record<ReportView, { label: TranslationKey; icon: LucideIcon }> = {
  siteSheet: { label: 'reports.tab.siteSheet', icon: ScrollText },
  moneyProof: { label: 'reports.tab.moneyProof', icon: Landmark },
  allExpenses: { label: 'reports.tab.allExpenses', icon: ShoppingCart },
  cash: { label: 'reports.tab.cash', icon: Wallet },
  fees: { label: 'reports.tab.fees', icon: BadgePercent },
  vendorBalances: { label: 'reports.tab.vendorBalances', icon: Scale },
};

interface Setup {
  code: string;
  today: string;
  views: ReportView[];
  office: boolean;
  projects: ProjectChoice[];
}

interface Props {
  access: BooksAccess;
  officeHref: string;
}

export function ReportsPanel(props: Props) {
  return (
    <ScreenErrorBoundary>
      <ReportsScreen {...props} />
    </ScreenErrorBoundary>
  );
}

function ReportsScreen({ access, officeHref }: Props) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const company = access.companyId;
    setFailed(false);
    Promise.all([
      supabase.from('companies').select('code, time_zone').eq('id', company).maybeSingle(),
      supabase.from('projects').select('id, code, name').eq('company_id', company).order('code'),
      supabase.rpc('report_site_sheet', { p_company: company }).select('project_id').limit(1),
      supabase.rpc('report_money_proof', { p_company: company, p_as_of: null }).select('sort_no').limit(1),
      supabase
        .rpc('report_all_expenses_totals', {
          p_company: company, p_basis: 'client', p_project: null, p_category: null, p_item: null, p_from: null, p_to: null, p_account: null, p_vendor: null, p_group: 'source',
        })
        .select('group_key')
        .limit(1),
      supabase.rpc('report_cash', { p_company: company }).select('account_id').limit(1),
      supabase.rpc('report_management_fees', { p_company: company, p_project: null, p_from: null, p_to: null }).select('entry_id').limit(1),
      supabase.rpc('office_safe', { p_company: company, p_from: null, p_to: null }).select('sort_no').limit(1),
    ]).then(([companyRow, projects, site, proof, expenses, cash, fees, office]) => {
      if (cancelled) return;
      const probes = [site, proof, expenses, cash, fees, office];
      if (companyRow.error || !companyRow.data || projects.error || probes.some((p) => p.error && !isNotFound(p.error))) return setFailed(true);
      const open: Record<ReportView, boolean> = {
        siteSheet: !site.error,
        moneyProof: !proof.error,
        allExpenses: !expenses.error,
        cash: !cash.error,
        fees: !fees.error,
        vendorBalances: !site.error,
      };
      setSetup({
        code: companyRow.data.code,
        today: todayIn(companyRow.data.time_zone ?? null),
        views: REPORT_VIEWS.filter((v) => open[v]),
        office: !office.error,
        projects: (projects.data ?? []) as ProjectChoice[],
      });
    });
    return () => {
      cancelled = true;
    };
  }, [access.companyId, attempt]);

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!setup) return <Spinner label={t('common.loading')} />;
  if (setup.views.length === 0) return <EmptyState icon={<ScrollText className="h-6 w-6" />} title={t('books.notFound')} />;

  const asked = params.get('report') as ReportView | null;
  const view = asked && setup.views.includes(asked) ? asked : setup.views[0];

  const select = (next: ReportView) =>
    setParams((prev) => {
      const query = new URLSearchParams(prev);
      query.set('report', next);
      query.delete('account');
      return query;
    });

  return (
    <ReportExportProvider companyId={access.companyId} companyCode={setup.code} today={setup.today} canExport={access.canExport}>
      <div className="space-y-5">
        <nav aria-label={t('reports.title')} className="flex gap-1 overflow-x-auto rounded-xl border border-ink-200 bg-white p-1 shadow-sm">
          {setup.views.map((v) => {
            const { label, icon: Icon } = META[v];
            const active = v === view;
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
                {t(label)}
              </button>
            );
          })}
          {setup.office && (
            <Link
              to={officeHref}
              className="ms-auto inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <Briefcase className="h-4 w-4" />
              {t('reports.tab.officeSafe')}
              <ExternalLink className="h-3.5 w-3.5 rtl:-scale-x-100" />
            </Link>
          )}
        </nav>

        <div key={view} className="animate-fade-in">
          {view === 'siteSheet' && <SiteSheetView access={access} />}
          {view === 'moneyProof' && <MoneyProofView access={access} today={setup.today} />}
          {view === 'allExpenses' && <AllExpensesView access={access} projects={setup.projects} />}
          {view === 'cash' && <CashReportView access={access} />}
          {view === 'fees' && <ManagementFeesView access={access} projects={setup.projects} />}
          {view === 'vendorBalances' && <VendorCommissionView access={access} projects={setup.projects} />}
        </div>
      </div>
    </ReportExportProvider>
  );
}
