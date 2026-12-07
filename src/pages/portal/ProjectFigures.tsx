import { useI18n } from '../../i18n/I18nProvider';
import type { Currency } from '../../types';
import { Money } from './Amounts';
import { usePortalFormat } from './format';
import { isZero, type PortalProject } from './portal';

/** The figures of one project: what is left, what he paid, what was spent and the management fee. */
export function ProjectFigures({ project, currency }: { project: PortalProject; currency: Currency }) {
  const { t } = useI18n();
  const format = usePortalFormat();
  const fixed = project.fixedFee;

  return (
    <div>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{t('portal.left')}</p>
        <p className="mt-1 text-3xl font-semibold text-ink-900">
          <Money value={project.left} currency={currency} withCode />
        </p>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-ink-500">{t('portal.paid')}</dt>
          <dd className="font-medium text-ink-900"><Money value={project.paid} currency={currency} /></dd>
        </div>
        {!isZero(project.openingFunds) && (
          <div>
            <dt className="text-xs text-ink-500">{t('portal.broughtForward')}</dt>
            <dd className="font-medium text-ink-900"><Money value={project.openingFunds} currency={currency} /></dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-ink-500">{t('portal.spent')}</dt>
          <dd className="font-medium text-ink-900"><Money value={project.spent} currency={currency} /></dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">{t('portal.fee')}</dt>
          <dd className="font-medium text-ink-900"><Money value={project.fee} currency={currency} /></dd>
        </div>
      </dl>
      {fixed && (
        <p className="mt-3 text-xs text-ink-600">
          {t('portal.fixedFee', {
            total: format.ltr(`${fixed.currency} ${format.amount(fixed.total, fixed.currency)}`),
            percent: format.number(fixed.percent),
            charged: format.ltr(`${fixed.currency} ${format.amount(fixed.charged, fixed.currency)}`),
          })}
        </p>
      )}
    </div>
  );
}
