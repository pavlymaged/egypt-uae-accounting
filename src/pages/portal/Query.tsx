import type { ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Alert, Spinner } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import type { QueryState } from './portal';
import { Unavailable } from './Unavailable';

interface Props<T> {
  state: QueryState<T>;
  retry: () => void;
  children: (rows: T[]) => ReactNode;
}

/** Shows what a portal call is doing: loading, "Not available", a retry on a real failure, or the rows. */
export function Query<T>({ state, retry, children }: Props<T>) {
  const { t } = useI18n();
  if (state.status === 'loading') return <Spinner label={t('common.loading')} />;
  if (state.status === 'unavailable') return <Unavailable />;
  if (state.status === 'failed') {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={retry}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  return <>{children(state.rows)}</>;
}
