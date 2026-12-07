import { ArrowLeft } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useClientPortal } from '../../auth/SessionProvider';
import { Badge, Card } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import { loadProjects, usePortalQuery } from './portal';
import { ProjectFigures } from './ProjectFigures';
import { QuotationsTab } from './QuotationsTab';
import { Query } from './Query';
import { StatementTab } from './StatementTab';
import { Unavailable } from './Unavailable';
import { VendorsTab } from './VendorsTab';

const TABS = ['statement', 'quotations', 'vendors'] as const;
type Tab = (typeof TABS)[number];

export function PortalProject() {
  const { t } = useI18n();
  const me = useClientPortal();
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab') ?? '';
  const tab: Tab = (TABS as readonly string[]).includes(asked) ? (asked as Tab) : 'statement';
  const { state, retry } = usePortalQuery(loadProjects);
  if (!me) return null;

  return (
    <div className="animate-fade-in space-y-5">
      <Link to="/portal" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800">
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
        {t('portal.back')}
      </Link>

      <Query state={state} retry={retry}>
        {(projects) => {
          // Only a project from his own list is ever opened; anything else is simply "Not available".
          const project = projects.find((p) => p.id === id);
          if (!project) return <Unavailable />;
          return (
            <div className="space-y-6">
              <Card className="p-5 sm:p-6">
                <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-500">
                  <bdi>{project.code}</bdi>
                  {!project.active && <Badge>{t('portal.inactive')}</Badge>}
                </p>
                <h1 className="mb-5 mt-0.5 text-xl font-semibold text-ink-900"><bdi>{project.name}</bdi></h1>
                <ProjectFigures project={project} currency={me.base_currency} />
              </Card>

              <div>
                <div role="tablist" aria-label={t('portal.tabs')} className="flex gap-1 overflow-x-auto border-b border-ink-200">
                  {TABS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      id={`portal-tab-${k}`}
                      aria-selected={tab === k}
                      aria-controls={`portal-panel-${k}`}
                      onClick={() => setParams({ tab: k }, { replace: true })}
                      className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                        tab === k ? 'border-brand-600 text-brand-800' : 'border-transparent text-ink-500 hover:text-ink-800'
                      }`}
                    >
                      {t(`portal.tab.${k}`)}
                    </button>
                  ))}
                </div>
                <div role="tabpanel" id={`portal-panel-${tab}`} aria-labelledby={`portal-tab-${tab}`} className="mt-5">
                  {tab === 'statement' && <StatementTab key={project.id} project={project} currency={me.base_currency} />}
                  {tab === 'quotations' && <QuotationsTab key={project.id} project={project} />}
                  {tab === 'vendors' && <VendorsTab key={project.id} project={project} />}
                </div>
              </div>
            </div>
          );
        }}
      </Query>
    </div>
  );
}
