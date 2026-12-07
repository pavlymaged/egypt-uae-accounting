import { useEffect, useState } from 'react';
import { AccessMethodChoice } from '../../components/access/AccessMethodChoice';
import type { SharedCredentials } from '../../components/access/ShareCredentialsDialog';
import { Alert } from '../../components/ui/Feedback';
import { Field, TextInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { useI18n } from '../../i18n/I18nProvider';
import { describeInviteFailure, sendInvite, type AccessMethod } from '../../lib/invite';
import { EMAIL_RE } from '../auth/LoginPage';
import type { Client } from './books';

interface Props {
  /** The client who gets the login. The dialog is open while this is set. */
  client: Client | null;
  companyId: string;
  onClose: () => void;
  onInvited: (email: string) => void;
  onCreated: (credentials: SharedCredentials) => void;
}

type Errors = Partial<Record<'full_name' | 'email', string>>;

/** Gives one client a login for the read-only portal. The login is made by the invite function with role "client". */
export function ClientLoginDialog({ client, companyId, onClose, onInvited, onCreated }: Props) {
  const { t } = useI18n();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [method, setMethod] = useState<AccessMethod>('temporary_password');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!client) return;
    setFullName(client.name);
    setEmail(client.email ?? '');
    setMethod('temporary_password');
    setErrors({});
    setFormError(null);
  }, [client]);

  async function give() {
    if (!client) return;
    const cleanEmail = email.trim().toLowerCase();
    const name = fullName.trim();
    const next: Errors = {};
    if (!name) next.full_name = t('invite.nameRequired');
    else if (name.length > 200) next.full_name = t('invite.nameInvalid');
    if (!EMAIL_RE.test(cleanEmail)) next.email = t('invite.emailInvalid');
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) return;

    setBusy(true);
    const result = await sendInvite('invite-company-user', method, {
      company_id: companyId,
      client_id: client.id,
      role: 'client',
      email: cleanEmail,
      full_name: name,
    });
    setBusy(false);
    if (result.ok) {
      if (result.temporaryPassword) return onCreated({ email: cleanEmail, password: result.temporaryPassword });
      return onInvited(cleanEmail);
    }
    const problem = describeInviteFailure(result);
    // Messages from the database are shown exactly as they are; "not found" is shown plainly.
    const message = problem.raw ?? (problem.key === 'invite.notFound' ? t('books.notFound') : t(problem.key, problem.vars));
    if (problem.field === 'email' || problem.field === 'full_name') setErrors({ [problem.field]: message });
    else setFormError(message);
  }

  return (
    <Modal
      open={client !== null}
      title={t('clientLogins.dialogTitle', { name: client?.name ?? '' })}
      description={t(method === 'invite' ? 'clientLogins.bodyInvite' : 'clientLogins.bodyTemp')}
      submitLabel={t(method === 'invite' ? 'invite.send' : 'invite.create')}
      busy={busy}
      onSubmit={() => void give()}
      onClose={onClose}
    >
      {formError && <Alert tone="error"><p dir="auto" className="whitespace-pre-line">{formError}</p></Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('invite.fullName')} error={errors.full_name}>
          {(id, d, invalid) => <TextInput id={id} dir="auto" maxLength={200} value={fullName} onChange={(e) => setFullName(e.target.value)} aria-describedby={d} invalid={invalid} autoFocus />}
        </Field>
        <Field label={t('invite.email')} error={errors.email}>
          {(id, d, invalid) => (
            <TextInput id={id} type="email" dir="ltr" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby={d} invalid={invalid} />
          )}
        </Field>
      </div>
      <AccessMethodChoice value={method} onChange={setMethod} />
    </Modal>
  );
}
