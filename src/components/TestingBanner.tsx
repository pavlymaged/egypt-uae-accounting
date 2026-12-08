import { FlaskConical } from 'lucide-react';
import { useSession } from '../auth/SessionProvider';
import { useI18n } from '../i18n/I18nProvider';

/**
 * Shown to staff while the two-step code is switched off for testing (the database switch app.mfa_required() is false).
 * It disappears by itself when the switch is turned back on, so nobody can forget it is off.
 */
export function TestingBanner() {
  const { identity } = useSession();
  const { t } = useI18n();
  if (identity?.kind !== 'staff' || identity.mfaRequired) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-950 sm:px-6">
      <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0">{t('testing.banner')}</p>
    </div>
  );
}
