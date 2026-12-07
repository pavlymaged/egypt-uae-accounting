import { KeyRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ResetPasswordAction } from '../../components/access/ResetPasswordAction';
import { Button } from '../../components/ui/Button';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../components/ui/Feedback';
import { Toggle } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import { supabase } from '../../lib/supabase';
import { ActiveBadge } from '../staff/StaffListPage';
import { dbErrorText } from './books';

interface ClientLogin {
  user_id: string;
  client_id: string;
  client_name: string;
  full_name: string;
  email: string;
  is_active: boolean;
  projects: number;
}

const COLUMNS = 'user_id, client_id, client_name, full_name, email, is_active, projects';

/** The client logins of one company. Shown only to people for whom `can_invite_client_user` is true. */
export function ClientLoginsPanel({ companyId, reloadKey }: { companyId: string; reloadKey: number }) {
  const { t } = useI18n();
  const [logins, setLogins] = useState<ClientLogin[] | null>(null);
  const [mayReset, setMayReset] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    (async () => {
      const { data, error } = await supabase.from('client_users_list').select(COLUMNS).eq('company_id', companyId).order('client_name').order('full_name');
      if (cancelled) return;
      if (error || !Array.isArray(data)) return setFailed(true);
      const rows = data as unknown as ClientLogin[];
      // The reset button is offered only where the database says this person may reset that login.
      const answers = await Promise.all(rows.map((r) => supabase.rpc('can_reset_password', { p_user: r.user_id })));
      if (cancelled) return;
      setMayReset(new Set(rows.filter((_, i) => answers[i].data === true).map((r) => r.user_id)));
      setLogins(rows);
    })();
    return () => {
      cancelled = true;
    };
  }, [companyId, reloadKey, attempt]);

  async function setActive(login: ClientLogin, active: boolean) {
    setBusyId(login.user_id);
    setNotice(null);
    const { error } = await supabase.rpc('set_client_user_active', { p_company: companyId, p_user: login.user_id, p_active: active });
    setBusyId(null);
    if (error) return setNotice({ tone: 'error', text: dbErrorText(error, t) });
    setNotice({ tone: 'success', text: t(active ? 'clientLogins.switchedOn' : 'clientLogins.switchedOff', { name: login.full_name }) });
    setAttempt((a) => a + 1);
  }

  if (failed) {
    return (
      <Alert tone="error" action={<Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }
  if (!logins) return <Spinner label={t('common.loading')} />;

  return (
    <div className="space-y-3">
      {notice && <Alert tone={notice.tone}><p dir="auto" className="whitespace-pre-line">{notice.text}</p></Alert>}
      <Card>
        <div className="space-y-1 border-b border-ink-200 px-5 py-4">
          <h2 className="text-base font-semibold text-ink-900">{t('clientLogins.title')}</h2>
          <p className="text-sm text-ink-500">{t('clientLogins.intro')}</p>
          <p className="text-xs text-ink-500">{t('clientLogins.count', { n: logins.length })}</p>
        </div>
        {logins.length === 0 ? (
          <EmptyState icon={<KeyRound className="h-6 w-6" />} title={t('clientLogins.empty')}>
            <p className="text-sm text-ink-500">{t('clientLogins.emptyHint')}</p>
          </EmptyState>
        ) : (
          <ul className="divide-y divide-ink-100">
            {logins.map((u) => (
              <li key={u.user_id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p dir="auto" className="font-medium text-ink-900">{u.full_name}</p>
                    {u.client_name.trim().toLowerCase() !== u.full_name.trim().toLowerCase() && <Badge tone="sky"><bdi>{u.client_name}</bdi></Badge>}
                    <ActiveBadge active={u.is_active} />
                  </div>
                  <p dir="ltr" className="truncate text-xs text-ink-500 rtl:text-end">{u.email}</p>
                  <p className="text-xs text-ink-500">{t('clientLogins.projects', { n: u.projects })}</p>
                </div>
                <div className="flex flex-wrap items-start gap-3">
                  {mayReset.has(u.user_id) && <ResetPasswordAction userId={u.user_id} name={u.full_name} email={u.email} />}
                  <div className="pt-2">
                    <Toggle
                      label={t('clientLogins.activeLabel')}
                      checked={u.is_active}
                      disabled={busyId === u.user_id}
                      onChange={(v) => void setActive(u, v)}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
