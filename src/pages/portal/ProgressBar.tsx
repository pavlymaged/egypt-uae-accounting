import { useI18n } from '../../i18n/I18nProvider';
import { paidShare } from './portal';

/** A thin bar: how much of the quotation is paid. The one figure the portal works out itself, in exact decimal maths. */
export function ProgressBar({ paid, quoted }: { paid: string; quoted: string }) {
  const { t } = useI18n();
  const share = paidShare(paid, quoted);
  return (
    <div
      role="progressbar"
      aria-label={t('portal.vendors.progress')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share)}
      className="h-1.5 w-full overflow-hidden rounded-full bg-ink-100"
    >
      <div className="h-full rounded-full bg-brand-600" style={{ width: `${share}%` }} />
    </div>
  );
}
