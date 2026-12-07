import { FileText } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card, EmptyState } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import { Money } from './Amounts';
import { usePortalFormat } from './format';
import { loadQuotationLines, loadQuotations, usePortalQuery, type PortalProject, type PortalQuotation } from './portal';
import { PortalDialog } from './PortalDialog';
import { Query } from './Query';

/** The approved quotations of the project, in the client's prices. A row opens its lines in a read-only panel. */
export function QuotationsTab({ project }: { project: PortalProject }) {
  const { t } = useI18n();
  const format = usePortalFormat();
  const load = useCallback(() => loadQuotations(project.id), [project.id]);
  const { state, retry } = usePortalQuery(load);
  const [open, setOpen] = useState<PortalQuotation | null>(null);

  return (
    <>
      <Query state={state} retry={retry}>
        {(quotations) =>
          quotations.length === 0 ? (
            <Card>
              <EmptyState icon={<FileText className="h-6 w-6" />} title={t('portal.quotations.empty')} />
            </Card>
          ) : (
            <Card>
              <ul className="divide-y divide-ink-100 sm:hidden">
                {quotations.map((q) => (
                  <li key={q.id} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink-900"><bdi>{q.reference}</bdi></p>
                        <p className="text-xs text-ink-500"><bdi>{q.vendorName}</bdi> · <bdi>{q.vendorCode}</bdi></p>
                        <p className="text-xs text-ink-500"><bdi>{q.trade}</bdi> · {format.date(q.date)}</p>
                      </div>
                      <div className="shrink-0 text-end">
                        <p className="text-xs text-ink-500">{t('portal.quotations.total')}</p>
                        <p className="text-sm font-medium text-ink-900"><Money value={q.total} currency={q.currency} withCode /></p>
                      </div>
                    </div>
                    <Button variant="secondary" className="!h-9 w-full" onClick={() => setOpen(q)}>{t('portal.quotations.view')}</Button>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[46rem] text-sm">
                  <thead>
                    <tr className="border-b border-ink-200 bg-ink-50/60 text-xs font-medium uppercase tracking-wide text-ink-500">
                      <th className="px-4 py-2.5 text-start">{t('portal.quotations.reference')}</th>
                      <th className="px-3 py-2.5 text-start">{t('portal.quotations.vendor')}</th>
                      <th className="px-3 py-2.5 text-start">{t('portal.quotations.trade')}</th>
                      <th className="px-3 py-2.5 text-start">{t('portal.quotations.date')}</th>
                      <th className="px-3 py-2.5 text-start">{t('portal.quotations.currency')}</th>
                      <th className="px-3 py-2.5 text-right">{t('portal.quotations.total')}</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {quotations.map((q) => (
                      <tr key={q.id}>
                        <td className="px-4 py-3 font-medium text-ink-900"><bdi>{q.reference}</bdi></td>
                        <td className="px-3 py-3">
                          <p className="text-ink-900"><bdi>{q.vendorName}</bdi></p>
                          <p className="text-xs text-ink-500"><bdi>{q.vendorCode}</bdi></p>
                        </td>
                        <td className="px-3 py-3 text-ink-700"><bdi>{q.trade}</bdi></td>
                        <td className="whitespace-nowrap px-3 py-3 text-ink-700">{format.date(q.date)}</td>
                        <td className="px-3 py-3 text-ink-700"><bdi>{q.currency}</bdi></td>
                        <td className="px-3 py-3 text-right font-medium text-ink-900"><Money value={q.total} currency={q.currency} /></td>
                        <td className="px-4 py-3 text-end">
                          <Button variant="secondary" className="!h-8 !px-3" onClick={() => setOpen(q)}>{t('portal.quotations.view')}</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )
        }
      </Query>
      {open && <LinesDialog quotation={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function LinesDialog({ quotation: q, onClose }: { quotation: PortalQuotation; onClose: () => void }) {
  const { t } = useI18n();
  const format = usePortalFormat();
  const load = useCallback(() => loadQuotationLines(q.id), [q.id]);
  const { state, retry } = usePortalQuery(load);

  return (
    <PortalDialog
      title={<bdi>{q.reference}</bdi>}
      subtitle={<><bdi>{q.vendorName}</bdi> · <bdi>{q.vendorCode}</bdi> · <bdi>{q.trade}</bdi></>}
      onClose={onClose}
    >
      <Query state={state} retry={retry}>
        {(lines) =>
          lines.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-500">{t('portal.lines.empty')}</p>
          ) : (
            <div className="space-y-4">
              <ul className="divide-y divide-ink-100 sm:hidden">
                {lines.map((l) => (
                  <li key={l.lineNo} className="space-y-1.5 py-3">
                    <p className="text-sm font-medium text-ink-900"><bdi>{l.description}</bdi></p>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                      <div>
                        <dt className="text-xs text-ink-500">{t('portal.lines.qty')}</dt>
                        <dd className="tabular-nums text-ink-900"><span dir="ltr" className="inline-block">{format.number(l.qty)} <bdi>{l.unit}</bdi></span></dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-500">{t('portal.lines.price')}</dt>
                        <dd className="text-ink-900"><Money value={l.unitPrice} currency={q.currency} /></dd>
                      </div>
                      <div className="col-span-2 flex items-baseline justify-between border-t border-ink-100 pt-1.5">
                        <dt className="text-xs text-ink-500">{t('portal.lines.total')}</dt>
                        <dd className="font-medium text-ink-900"><Money value={l.total} currency={q.currency} /></dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink-200 text-xs font-medium uppercase tracking-wide text-ink-500">
                      <th className="px-2 py-2 text-start">{t('portal.lines.description')}</th>
                      <th className="px-2 py-2 text-right">{t('portal.lines.qty')}</th>
                      <th className="px-2 py-2 text-start">{t('portal.lines.unit')}</th>
                      <th className="px-2 py-2 text-right">{t('portal.lines.price')}</th>
                      <th className="px-2 py-2 text-right">{t('portal.lines.total')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {lines.map((l) => (
                      <tr key={l.lineNo}>
                        <td className="px-2 py-2.5 text-ink-900"><bdi>{l.description}</bdi></td>
                        <td dir="ltr" className="px-2 py-2.5 text-right tabular-nums text-ink-900">{format.number(l.qty)}</td>
                        <td className="px-2 py-2.5 text-ink-700"><bdi>{l.unit}</bdi></td>
                        <td className="px-2 py-2.5 text-right text-ink-900"><Money value={l.unitPrice} currency={q.currency} /></td>
                        <td className="px-2 py-2.5 text-right font-medium text-ink-900"><Money value={l.total} currency={q.currency} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-baseline justify-between rounded-lg bg-ink-50 px-4 py-3">
                <span className="text-sm font-medium text-ink-700">{t('portal.quotations.total')}</span>
                <span className="text-base font-semibold text-ink-900"><Money value={q.total} currency={q.currency} withCode /></span>
              </div>
            </div>
          )
        }
      </Query>
    </PortalDialog>
  );
}
