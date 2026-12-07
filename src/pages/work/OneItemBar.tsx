import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import { WORK_MARK } from './work';

/**
 * For the lists that have no page of their own for one item (Thalatha's service fees and expenses): when My Work opens
 * an item there (`?entry=ID`), the list shows just that item, with the same buttons it always has, and this bar says so.
 * "Show all" gives back the whole list and ends the visit from My Work.
 */
export function OneItemBar() {
  const { t } = useI18n();
  const [, setParams] = useSearchParams();
  const showAll = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('entry');
        next.delete(WORK_MARK);
        return next;
      },
      { replace: true },
    );
  return (
    <Alert tone="info" action={<Button variant="secondary" onClick={showAll}>{t('work.showAll')}</Button>}>
      {t('work.onlyThis')}
    </Alert>
  );
}
