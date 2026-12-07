import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n/I18nProvider';
import { WORK_MARK } from './work';
import { onWorkDone } from './workSignal';

export const WORK_PATH = '/my-work';

/**
 * Sits at the top of every screen. When the person opened an item from the inbox (the address carries `work=...`):
 *   - a "Back to My Work" link stays on top of the screen the item opened on,
 *   - closing the item (its address parameter goes away) takes the person back to the inbox, and
 *   - so does a successful action on it (post, return, approve, confirm ...), with the success text shown there.
 * The screens themselves know nothing about this.
 */
export function WorkReturn() {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const mark = new URLSearchParams(location.search).get(WORK_MARK);
  const wasOpen = useRef(false);
  const latestMark = useRef<string | null>(mark);
  latestMark.current = mark;

  // The item was open and now it is closed: the person is done with it.
  useEffect(() => {
    if (!mark || mark === '-') {
      wasOpen.current = false;
      return;
    }
    const params = new URLSearchParams(location.search);
    const open = mark.split(',').some((name) => Boolean(params.get(name)));
    if (open) wasOpen.current = true;
    else if (wasOpen.current) {
      wasOpen.current = false;
      navigate(WORK_PATH, { replace: true });
    }
  }, [location.search, mark, navigate]);

  // An action just succeeded on an item that was opened from the inbox.
  useEffect(
    () =>
      onWorkDone((message) => {
        if (message === null || !latestMark.current) return;
        wasOpen.current = false;
        navigate(WORK_PATH, { replace: true, state: { notice: message } });
      }),
    [navigate],
  );

  if (!mark) return null;
  return (
    <div className="mb-4">
      <Link
        to={WORK_PATH}
        className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-800 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
        {t('work.back')}
      </Link>
    </div>
  );
}
