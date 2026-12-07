import { Ban } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { EmptyState } from '../../components/ui/Feedback';

/** The one thing a client sees when the database answers "not found". */
export function Unavailable() {
  const { t } = useI18n();
  return <EmptyState icon={<Ban className="h-6 w-6" />} title={t('portal.unavailable')} />;
}
