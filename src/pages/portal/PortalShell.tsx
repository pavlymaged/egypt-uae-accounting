import { Landmark, LogOut } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { useClientPortal, useSession } from '../../auth/SessionProvider';
import { ScreenErrorBoundary } from '../../components/ui/ScreenErrorBoundary';
import { useI18n } from '../../i18n/I18nProvider';
import { usePortalFormat } from './format';
import { PortalFormatProvider } from './FormatProvider';

type Choice = 'en' | 'ar' | 'ar-digits';

function LanguageChoice() {
  const { t, lang, setLang } = useI18n();
  const { digits, setDigits } = usePortalFormat();
  const value: Choice = lang === 'en' ? 'en' : digits === 'arabic' ? 'ar-digits' : 'ar';

  function choose(next: Choice) {
    setLang(next === 'en' ? 'en' : 'ar');
    if (next !== 'en') setDigits(next === 'ar-digits' ? 'arabic' : 'latin');
  }

  return (
    <select
      aria-label={t('portal.language')}
      value={value}
      onChange={(e) => choose(e.target.value as Choice)}
      className="h-9 rounded-lg border border-ink-200 bg-white px-2.5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
    >
      <option value="en" lang="en">English</option>
      <option value="ar" lang="ar">العربية</option>
      <option value="ar-digits" lang="ar">العربية (٠١٢٣)</option>
    </select>
  );
}

/** The client's own small app: the company name, his name, a language choice and Sign out. No company menu. */
export function PortalShell() {
  const { t } = useI18n();
  const me = useClientPortal();
  const { signOut } = useSession();
  if (!me) return null;

  return (
    <PortalFormatProvider>
      <div className="min-h-screen bg-ink-50">
        <header className="border-b border-ink-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white">
                <Landmark className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-900"><bdi>{me.company_name}</bdi></p>
                <p className="truncate text-xs text-ink-500"><bdi>{me.client_name}</bdi></p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <LanguageChoice />
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label={t('common.signOut')}
                className="inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900 sm:px-3"
              >
                <LogOut className="h-4 w-4 rtl:-scale-x-100" />
                <span className="hidden sm:inline">{t('common.signOut')}</span>
              </button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
          <ScreenErrorBoundary>
            <Outlet />
          </ScreenErrorBoundary>
        </main>
      </div>
    </PortalFormatProvider>
  );
}
