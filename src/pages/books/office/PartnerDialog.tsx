import { useEffect, useState } from 'react';
import { Alert } from '../../../components/ui/Feedback';
import { Field, TextArea, TextInput, Toggle } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, fieldFromMessage, type BooksAccess } from '../books';
import type { Partner } from './office';

type PartnerField = 'name' | 'phone' | 'email' | 'notes';

const PREFIXES: [string, PartnerField][] = [
  ['Partner name:', 'name'],
  ['Name:', 'name'],
  ['Phone:', 'phone'],
  ['Email:', 'email'],
  ['Notes:', 'notes'],
];

interface Props {
  open: boolean;
  access: BooksAccess;
  partner: Partner | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function PartnerDialog({ open, access, partner, onClose, onSaved }: Props) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: PartnerField | null; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(partner?.name ?? '');
    setPhone(partner?.phone ?? '');
    setEmail(partner?.email ?? '');
    setNotes(partner?.notes ?? '');
    setActive(partner?.is_active ?? true);
    setError(null);
  }, [open, partner]);

  async function save() {
    setBusy(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('save_partner', {
      p_company: access.companyId,
      p_id: partner?.id ?? null,
      p_name: name.trim(),
      p_phone: phone.trim(),
      p_email: email.trim(),
      p_notes: notes.trim(),
      p_active: active,
    });
    setBusy(false);
    if (rpcError || typeof data !== 'string') {
      if (rpcError?.message?.trim().toLowerCase() === 'not found') {
        return setError({ field: null, text: access.selfService ? t('partners.onlyOwner') : t('partners.onlyManager') });
      }
      const text = dbErrorText(rpcError, t);
      return setError({ field: fieldFromMessage(text, PREFIXES), text });
    }
    onSaved(partner ? t('partners.saved') : t('partners.added'));
  }

  const errorFor = (field: PartnerField) => (error?.field === field ? error.text : null);

  return (
    <Modal
      open={open}
      title={partner ? t('partners.editTitle') : t('partners.addTitle')}
      description={partner ? undefined : t('partners.formHint')}
      submitLabel={busy ? t('common.saving') : t('common.save')}
      busy={busy}
      onSubmit={save}
      onClose={onClose}
    >
      {error && !error.field && <Alert tone="error">{error.text}</Alert>}
      <Field label={t('partners.field.name')} error={errorFor('name')}>
        {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} value={name} maxLength={200} autoFocus onChange={(e) => setName(e.target.value)} />}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('clients.field.phone')} optional error={errorFor('phone')}>
          {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} dir="ltr" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}
        </Field>
        <Field label={t('clients.field.email')} optional error={errorFor('email')}>
          {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
      </div>
      <Field label={t('clients.field.notes')} optional error={errorFor('notes')}>
        {(id, d, invalid) => <TextArea id={id} aria-describedby={d} invalid={invalid} value={notes} onChange={(e) => setNotes(e.target.value)} />}
      </Field>
      <Toggle checked={active} onChange={setActive} label={t('common.active')} description={t('partners.activeHint')} />
    </Modal>
  );
}
