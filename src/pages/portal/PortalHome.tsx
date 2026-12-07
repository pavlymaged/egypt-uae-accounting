import { ChevronRight, FolderOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, EmptyState } from '../../components/ui/Feedback';
import { useClientPortal } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { loadProjects, usePortalQuery } from './portal';
import { ProjectFigures } from './ProjectFigures';
import { Query } from './Query';

export function PortalHome() {
  const { t } = useI18n();
  const me = useClientPortal();
  const { state, retry } = usePortalQuery(loadProjects);
  if (!me) return null;

  return (
    <div className="animate-fade-in space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{t('portal.title')}</h1>
      <Query state={state} retry={retry}>
        {(projects) =>
          projects.length === 0 ? (
            <div className="rounded-xl border border-ink-200 bg-white shadow-sm">
              <EmptyState icon={<FolderOpen className="h-6 w-6" />} title={t('portal.noProjects')} />
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/portal/project/${p.id}`}
                    className="block h-full rounded-2xl border border-ink-200 bg-white p-5 shadow-sm transition hover:border-brand-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-500">
                          <bdi>{p.code}</bdi>
                          {!p.active && <Badge>{t('portal.inactive')}</Badge>}
                        </p>
                        <h2 className="mt-0.5 text-base font-semibold text-ink-900"><bdi>{p.name}</bdi></h2>
                      </div>
                      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-ink-300 rtl:-scale-x-100" />
                    </div>
                    <div className="mt-4">
                      <ProjectFigures project={p} currency={me.base_currency} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </Query>
    </div>
  );
}
