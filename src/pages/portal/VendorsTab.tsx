import { HardHat } from 'lucide-react';
import { useCallback } from 'react';
import { Card, EmptyState } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import { Money } from './Amounts';
import { loadVendors, usePortalQuery, type PortalProject } from './portal';
import { ProgressBar } from './ProgressBar';
import { Query } from './Query';

/** How far each vendor of the project is paid: quoted, paid and still to pay, in the client's prices. */
export function VendorsTab({ project }: { project: PortalProject }) {
  const { t } = useI18n();
  const load = useCallback(() => loadVendors(project.id), [project.id]);
  const { state, retry } = usePortalQuery(load);

  return (
    <Query state={state} retry={retry}>
      {(vendors) =>
        vendors.length === 0 ? (
          <Card>
            <EmptyState icon={<HardHat className="h-6 w-6" />} title={t('portal.vendors.empty')} />
          </Card>
        ) : (
          <Card>
            <ul className="divide-y divide-ink-100 sm:hidden">
              {vendors.map((v) => (
                <li key={v.id} className="space-y-3 px-4 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-ink-900"><bdi>{v.name}</bdi></p>
                    <p className="text-xs text-ink-500"><bdi>{v.code}</bdi> · <bdi>{v.trade}</bdi></p>
                  </div>
                  <dl className="grid grid-cols-3 gap-x-3 text-sm">
                    <div className="min-w-0">
                      <dt className="text-xs text-ink-500">{t('portal.vendors.quoted')}</dt>
                      <dd className="text-ink-900"><Money value={v.quoted} currency={v.currency} /></dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-ink-500">{t('portal.vendors.paid')}</dt>
                      <dd className="text-ink-900"><Money value={v.paid} currency={v.currency} /></dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-ink-500">{t('portal.vendors.stillToPay')}</dt>
                      <dd className="font-medium text-ink-900"><Money value={v.left} currency={v.currency} /></dd>
                    </div>
                  </dl>
                  <p className="text-xs text-ink-500">{t('portal.vendors.currency')}: <bdi>{v.currency}</bdi></p>
                  <ProgressBar paid={v.paid} quoted={v.quoted} />
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[44rem] text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50/60 text-xs font-medium uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-2.5 text-start">{t('portal.vendors.vendor')}</th>
                    <th className="px-3 py-2.5 text-start">{t('portal.vendors.trade')}</th>
                    <th className="px-3 py-2.5 text-start">{t('portal.vendors.currency')}</th>
                    <th className="px-3 py-2.5 text-right">{t('portal.vendors.quoted')}</th>
                    <th className="px-3 py-2.5 text-right">{t('portal.vendors.paid')}</th>
                    <th className="px-3 py-2.5 text-right">{t('portal.vendors.stillToPay')}</th>
                    <th className="px-4 py-2.5"><span className="sr-only">{t('portal.vendors.progress')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {vendors.map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink-900"><bdi>{v.name}</bdi></p>
                        <p className="text-xs text-ink-500"><bdi>{v.code}</bdi></p>
                      </td>
                      <td className="px-3 py-3 text-ink-700"><bdi>{v.trade}</bdi></td>
                      <td className="px-3 py-3 text-ink-700"><bdi>{v.currency}</bdi></td>
                      <td className="px-3 py-3 text-right text-ink-900"><Money value={v.quoted} currency={v.currency} /></td>
                      <td className="px-3 py-3 text-right text-ink-900"><Money value={v.paid} currency={v.currency} /></td>
                      <td className="px-3 py-3 text-right font-medium text-ink-900"><Money value={v.left} currency={v.currency} /></td>
                      <td className="w-32 px-4 py-3"><ProgressBar paid={v.paid} quoted={v.quoted} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      }
    </Query>
  );
}
