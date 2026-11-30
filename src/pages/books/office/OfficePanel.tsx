import { HandCoins, Landmark, PiggyBank, UsersRound, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Alert, Spinner } from '../../../components/ui/Feedback';
import { ScreenErrorBoundary } from '../../../components/ui/ScreenErrorBoundary';
import type { TranslationKey } from '../../../i18n/en';
import { useI18n } from '../../../i18n/I18nProvider';
import { todayIn } from '../../../lib/dates';
import { supabase } from '../../../lib/supabase';
import type { BooksAccess } from '../books';
import { OfficeEntriesView } from './OfficeEntriesView';
import { OfficeSafeView } from './OfficeSafeView';
import { OFFICE_VIEWS, type OfficeView } from './office';
import { PartnersView } from './PartnersView';

const META: Record<OfficeView, { label: TranslationKey; icon: LucideIcon }> = {
  safe: { label: 'office.tab.safe', icon: Landmark },
  income: { label: 'office.tab.income', icon: PiggyBank },
  partners: { label: 'office.tab.partners', icon: UsersRound },
  distributions: { label: 'office.tab.distributions', icon: HandCoins },
};

const LEDGER_VIEWS: OfficeView[] = ['safe', 'partners'];

export function OfficePanel({ access }: { access: BooksAccess }) {
  return (
    <ScreenErrorBoundary>
      <OfficeScreen access={access} />
    </ScreenErrorBoundary>
  );
}

function OfficeScreen({ access }: { access: BooksAccess }) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [setup, setSetup] = useState<{ today: string; ledger: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    Promise.all([
      supabase.from('companies').select('time_zone').eq('id', access.companyId).maybeSingle(),
      supabase.rpc('office_safe', { p_company: access.companyId, p_from: null, p_to: null }).select('sort_no').limit(1),
    ]).then(([company, probe]) => {
      if (cancelled) return;
      const refused = probe.error?.message?.trim().toLowerCase() === 'not found';
      if (company.error || (probe.error && !refused)) return setFailed(true);
      setSetup({ today: todayIn(company.data?.time_zone ?? null), ledger: !probe.error });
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

  const views = OFFICE_VIEWS.filter((v) => setup.ledger || !LEDGER_VIEWS.includes(v));
  const asked = params.get('office') as OfficeView | null;
  const view = asked && views.includes(asked) ? asked : views[0];

  const select = (next: OfficeView) =>
    setParams((prev) => {
      const query = new URLSearchParams(prev);
      query.set('office', next);
      query.delete('entry');
      query.delete('partner');
      return query;
    });

  return (
    <div className="space-y-5">
      <nav aria-label={t('office.title')} className="flex gap-1 overflow-x-auto rounded-xl border border-ink-200 bg-white p-1 shadow-sm">
        {views.map((v) => {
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
      </nav>

      <div key={view} className="animate-fade-in">
        {view === 'safe' && <OfficeSafeView access={access} today={setup.today} />}
        {view === 'income' && <OfficeEntriesView mode="income" access={access} today={setup.today} />}
        {view === 'partners' && <PartnersView access={access} />}
        {view === 'distributions' && <OfficeEntriesView mode="distribution" access={access} today={setup.today} />}
      </div>
    </div>
  );
}
