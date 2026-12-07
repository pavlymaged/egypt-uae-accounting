import { CheckCircle2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import type { TranslationKey } from '../../i18n/en';
import { useI18n } from '../../i18n/I18nProvider';
import { toUnits } from '../../lib/decimal';
import { numberText } from '../../lib/money';
import { supabase } from '../../lib/supabase';
import { dbErrorText, fieldFromMessage } from '../books/books';
import type { EntryStatus } from '../books/entries/entries';
import { OfficePreviewBox, useOfficePreview, type OfficePreviewInput } from '../books/office/OfficePreview';
import { money, type BalanceAccount } from '../books/transfers/transfers';
import { BASE } from './thalatha';
import { notifyWorkDone } from '../work/workSignal';

export interface CommonValues {
  p_entry: string | null;
  p_date: string | null;
  p_account: string | null;
  p_amount: string | null;
  p_rate: string | null;
  p_notes: string;
  p_receipt_link: string;
}

export interface SavedEntry {
  entry_id: string;
  status: EntryStatus;
  reject_comment: string | null;
  entry_date: string;
  account_id: string;
  currency: string;
  amount: string;
  rate: string;
  notes: string | null;
  receipt_link: string | null;
}

type Next = 'none' | 'submit';
type Busy = Next | 'post';
type SaveResult = { data: unknown; error: { message?: string } | null };

const COMMON_PREFIXES: [string, string][] = [
  ['Date:', 'date'],
  ['Account:', 'account'],
  ['Receiving account:', 'account'],
  ['Paying account:', 'account'],
  ['Amount:', 'amount'],
  ['Exchange rate:', 'rate'],
  ['Rate:', 'rate'],
  ['Notes:', 'notes'],
  ['Receipt link:', 'link'],
];

const isNumberText = (v: string) => v !== '' && toUnits(v, 20) !== null;

interface Props {
  open: boolean;
  title: string;
  description: string;
  companyId: string;
  entry: SavedEntry | null;
  accounts: BalanceAccount[];
  accountLabel: string;
  today: string;
  prefixes: [string, string][];
  done: { submitted: TranslationKey; posted: TranslationKey };
  /** Called with the shared values; the caller adds its own fields and calls its save function. */
  save: (values: CommonValues) => PromiseLike<SaveResult>;
  onSaveError?: (message: string) => void;
  children: (errorFor: (field: string) => string | null) => ReactNode;
  amountPrefill?: string | null;
  onClose: () => void;
  onChanged: () => void;
  onDone: (message: string) => void;
}

export function EntryFormShell(props: Props) {
  const { open, entry, accounts, companyId, today, amountPrefill } = props;
  const { t } = useI18n();
  const [entryId, setEntryId] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [notes, setNotes] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<Busy | null>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [error, setError] = useState<{ field: string | null; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setEntryId(entry?.entry_id ?? null);
    setDate(entry?.entry_date ?? today);
    setAccountId(entry?.account_id ?? '');
    setAmount(entry?.amount ?? '');
    setRate(entry && entry.currency !== BASE ? entry.rate : '');
    setNotes(entry?.notes ?? '');
    setLink(entry?.receipt_link ?? '');
    setError(null);
    setBusy(null);
    setSubmitted(null);
  }, [open, entry, today]);

  useEffect(() => {
    if (open && amountPrefill) setAmount(amountPrefill);
  }, [open, amountPrefill]);

  const savedAccount = entry?.account_id;
  const accountOptions = useMemo(
    () => accounts.filter((a) => a.kind !== 'custody' && (a.is_active || a.account_id === savedAccount)),
    [accounts, savedAccount],
  );
  const account = accountOptions.find((a) => a.account_id === accountId) ?? null;
  const needsRate = !!account && account.currency !== BASE;
  const amountText = numberText(amount);
  const rateText = needsRate ? numberText(rate) : '';

  const previewInput: OfficePreviewInput | null =
    account && isNumberText(amountText) && (!needsRate || isNumberText(rateText))
      ? { companyId, accountId: account.account_id, amount: amountText, rate: rateText || null }
      : null;
  const preview = useOfficePreview(submitted ? null : previewInput);

  const prefixes = useMemo(() => [...props.prefixes, ...COMMON_PREFIXES], [props.prefixes]);

  async function save(next: Next) {
    const bad = ([['amount', amountText], ['rate', rateText]] as [string, string][]).find(([, v]) => v !== '' && toUnits(v, 20) === null);
    if (bad) return setError({ field: bad[0], text: t('payments.err.number') });
    setBusy(next);
    setError(null);
    const { data, error: saveError } = await props.save({
      p_entry: entryId,
      p_date: date || null,
      p_account: accountId || null,
      p_amount: amountText || null,
      p_rate: rateText || null,
      p_notes: notes.trim(),
      p_receipt_link: link.trim(),
    });
    if (saveError || typeof data !== 'string') {
      setBusy(null);
      const text = dbErrorText(saveError, t);
      props.onSaveError?.(text);
      return setError({ field: fieldFromMessage(text, prefixes), text });
    }
    setEntryId(data);
    if (next === 'none') {
      setBusy(null);
      notifyWorkDone(null);
      return props.onDone(t('payments.savedDraft'));
    }
    const { error: submitError } = await supabase.rpc('submit_entry', { p_entry: data });
    setBusy(null);
    props.onChanged();
    notifyWorkDone(null);
    if (submitError) return setError({ field: null, text: t('payments.nextRefused', { message: dbErrorText(submitError, t) }) });
    setSubmitted(data);
  }

  /** The entry is out of this person's hands (submitted or posted): close the form and tell My Work. */
  function finish(text: string) {
    props.onDone(text);
    notifyWorkDone(text);
  }

  async function post() {
    if (!submitted) return;
    setBusy('post');
    setError(null);
    const { error: postError } = await supabase.rpc('post_entry', { p_entry: submitted });
    setBusy(null);
    if (postError) return setError({ field: null, text: dbErrorText(postError, t) });
    finish(t(props.done.posted));
  }

  const errorFor = (field: string) => (error?.field === field ? error.text : null);

  if (submitted) {
    return (
      <Modal
        open={open}
        title={props.title}
        submitLabel={t('common.close')}
        busy={busy !== null}
        onSubmit={() => finish(t(props.done.submitted))}
        onClose={() => finish(t(props.done.submitted))}
        extraActions={
          <Button type="button" loading={busy === 'post'} disabled={busy !== null} onClick={post}>
            {t('payments.action.post')}
          </Button>
        }
      >
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <p>{t('thalatha.form.submittedNow')}</p>
        </div>
        {error && <Alert tone="error">{error.text}</Alert>}
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      wide
      title={props.title}
      description={props.description}
      submitLabel={busy === 'none' ? t('common.saving') : t('payments.saveDraft')}
      busy={busy !== null}
      onSubmit={() => save('none')}
      onClose={props.onClose}
      extraActions={
        <Button type="button" loading={busy === 'submit'} disabled={busy !== null} onClick={() => save('submit')}>
          {t('payments.saveSubmit')}
        </Button>
      }
    >
      {entry?.status === 'rejected' && entry.reject_comment && <Alert tone="warning">{t('thalatha.form.returnedWith', { comment: entry.reject_comment })}</Alert>}
      {error && !error.field && <Alert tone="error">{error.text}</Alert>}

      {props.children(errorFor)}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('payments.field.date')} error={errorFor('date')}>
          {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <Field label={props.accountLabel} error={errorFor('account')} hint={accountOptions.length === 0 ? t('office.noAccounts') : undefined}>
          {(id, d, invalid) => (
            <SelectInput id={id} aria-describedby={d} invalid={invalid} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">{t('payments.chooseAccount')}</option>
              {accountOptions.map((a) => (
                <option key={a.account_id} value={a.account_id}>{`${a.name} (${a.currency}) - ${money(a.balance, a.currency)}`}</option>
              ))}
            </SelectInput>
          )}
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={account ? t('office.field.amountIn', { currency: account.currency }) : t('office.field.amount')} error={errorFor('amount')}>
          {(id, d, invalid) => (
            <TextInput id={id} aria-describedby={d} invalid={invalid} inputMode="decimal" dir="ltr" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
          )}
        </Field>
        {needsRate && account && (
          <Field label={t('payments.field.rate')} error={errorFor('rate')} hint={t('payments.rateHint', { currency: account.currency, base: BASE })}>
            {(id, d, invalid) => (
              <TextInput id={id} aria-describedby={d} invalid={invalid} inputMode="decimal" dir="ltr" value={rate} placeholder="0.00" onChange={(e) => setRate(e.target.value)} />
            )}
          </Field>
        )}
      </div>

      <OfficePreviewBox state={preview} baseCurrency={BASE} />

      <Field label={t('payments.field.link')} optional error={errorFor('link')}>
        {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} type="url" dir="ltr" value={link} placeholder="https://" onChange={(e) => setLink(e.target.value)} />}
      </Field>
      <Field label={t('payments.field.notes')} optional error={errorFor('notes')}>
        {(id, d, invalid) => <TextArea id={id} aria-describedby={d} invalid={invalid} value={notes} onChange={(e) => setNotes(e.target.value)} />}
      </Field>
    </Modal>
  );
}
