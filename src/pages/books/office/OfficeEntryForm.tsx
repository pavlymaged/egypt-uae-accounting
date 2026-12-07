import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { useI18n } from '../../../i18n/I18nProvider';
import { toUnits } from '../../../lib/decimal';
import { numberText } from '../../../lib/money';
import { supabase } from '../../../lib/supabase';
import { dbErrorText, fieldFromMessage, type BooksAccess } from '../books';
import { money, type BalanceAccount } from '../transfers/transfers';
import { INCOME_TYPE_LABEL, INCOME_TYPE_ORDER, type IncomeType, type OfficeEntry, type OfficeEntryMode, type Partner } from './office';
import { OfficePreviewBox, useOfficePreview, type OfficePreviewInput } from './OfficePreview';
import { notifyWorkDone } from '../../work/workSignal';

type FormField = 'type' | 'date' | 'account' | 'amount' | 'rate' | 'partner' | 'notes' | 'link';

const PREFIXES: [string, FormField][] = [
  ['Type:', 'type'],
  ['Income type:', 'type'],
  ['Date:', 'date'],
  ['Account:', 'account'],
  ['Receiving account:', 'account'],
  ['Paying account:', 'account'],
  ['Amount:', 'amount'],
  ['Exchange rate:', 'rate'],
  ['Rate:', 'rate'],
  ['Partner:', 'partner'],
  ['Notes:', 'notes'],
  ['Receipt link:', 'link'],
];

type Next = 'none' | 'submit' | 'post';

interface Props {
  open: boolean;
  mode: OfficeEntryMode;
  access: BooksAccess;
  entry: OfficeEntry | null;
  accounts: BalanceAccount[];
  partners: Partner[];
  types: IncomeType[];
  today: string;
  onClose: () => void;
  onChanged: () => void;
  onDone: (message: string) => void;
}

const isNumberText = (v: string) => v !== '' && toUnits(v, 20) !== null;

export function OfficeEntryForm({ open, mode, access, entry, accounts, partners, types, today, onClose, onChanged, onDone }: Props) {
  const { t } = useI18n();
  const [entryId, setEntryId] = useState<string | null>(null);
  const [type, setType] = useState('');
  const [date, setDate] = useState('');
  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [notes, setNotes] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<Next | null>(null);
  const [error, setError] = useState<{ field: FormField | null; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setEntryId(entry?.entry_id ?? null);
    setType(entry?.income_type ?? '');
    setDate(entry?.entry_date ?? today);
    setAccountId(entry?.account_id ?? '');
    setAmount(entry?.amount ?? '');
    setRate(entry && entry.currency !== access.currency ? entry.rate : '');
    setPartnerId(entry?.partner_id ?? '');
    setNotes(entry?.notes ?? '');
    setLink(entry?.receipt_link ?? '');
    setError(null);
    setBusy(null);
  }, [open, entry, today, access.currency]);

  const sortedTypes = useMemo(() => {
    const rank = (code: string) => {
      const i = INCOME_TYPE_ORDER.indexOf(code);
      return code === 'capital' ? 1000 : i < 0 ? 500 : i;
    };
    return [...types].sort((a, b) => rank(a.code) - rank(b.code));
  }, [types]);

  const savedAccount = entry?.account_id;
  const accountOptions = useMemo(
    () => accounts.filter((a) => a.kind !== 'custody' && (a.is_active || a.account_id === savedAccount)),
    [accounts, savedAccount],
  );
  const savedPartner = entry?.partner_id;
  const partnerOptions = useMemo(() => partners.filter((p) => p.is_active || p.id === savedPartner), [partners, savedPartner]);

  const account = accountOptions.find((a) => a.account_id === accountId) ?? null;
  const needsRate = !!account && account.currency !== access.currency;
  const needsPartner = mode === 'distribution' || type === 'capital';
  const amountText = numberText(amount);
  const rateText = needsRate ? numberText(rate) : '';

  const previewInput: OfficePreviewInput | null =
    account && isNumberText(amountText) && (!needsRate || isNumberText(rateText))
      ? { companyId: access.companyId, accountId: account.account_id, amount: amountText, rate: rateText || null }
      : null;
  const preview = useOfficePreview(previewInput);
  const secondStep: Next = access.selfService ? (access.canPost ? 'post' : 'none') : 'submit';

  const typeLabel = (it: IncomeType) => (INCOME_TYPE_LABEL[it.code] ? t(INCOME_TYPE_LABEL[it.code]) : it.name_en);

  async function save(next: Next) {
    const bad = ([['amount', amountText], ['rate', rateText]] as [FormField, string][]).find(([, v]) => v !== '' && toUnits(v, 20) === null);
    if (bad) return setError({ field: bad[0], text: t('payments.err.number') });
    setBusy(next);
    setError(null);
    const common = {
      p_company: access.companyId,
      p_entry: entryId,
      p_date: date || null,
      p_account: accountId || null,
      p_amount: amountText || null,
      p_rate: rateText || null,
      p_notes: notes.trim(),
      p_receipt_link: link.trim(),
    };
    const { data, error: saveError } =
      mode === 'income'
        ? await supabase.rpc('save_office_income', { ...common, p_type: type || null, p_partner: needsPartner ? partnerId || null : null })
        : await supabase.rpc('save_partner_distribution', { ...common, p_partner: partnerId || null });
    if (saveError || typeof data !== 'string') {
      setBusy(null);
      const text = dbErrorText(saveError, t);
      return setError({ field: fieldFromMessage(text, PREFIXES), text });
    }
    if (next === 'none') {
      setBusy(null);
      notifyWorkDone(null);
      return onDone(t('payments.savedDraft'));
    }
    const { error: nextError } = await supabase.rpc(next === 'submit' ? 'submit_entry' : 'post_entry', { p_entry: data });
    setBusy(null);
    if (nextError) {
      setEntryId(data);
      onChanged();
      notifyWorkDone(null);
      return setError({ field: null, text: t('payments.nextRefused', { message: dbErrorText(nextError, t) }) });
    }
    const doneText =
      mode === 'income'
        ? t(next === 'submit' ? 'officeIncome.done.submitted' : 'officeIncome.done.posted')
        : t(next === 'submit' ? 'distributions.done.submitted' : 'distributions.done.posted');
    onDone(doneText);
    notifyWorkDone(doneText);
  }

  const errorFor = (field: FormField) => (error?.field === field ? error.text : null);
  const title = mode === 'income' ? (entryId ? t('officeIncome.editTitle') : t('officeIncome.addTitle')) : entryId ? t('distributions.editTitle') : t('distributions.addTitle');

  const partnerField = (
    <Field label={t('office.field.partner')} error={errorFor('partner')} hint={partnerOptions.length === 0 ? t('office.noPartners') : undefined}>
      {(id, d, invalid) => (
        <SelectInput id={id} aria-describedby={d} invalid={invalid} value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
          <option value="">{t('office.choosePartner')}</option>
          {partnerOptions.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </SelectInput>
      )}
    </Field>
  );

  return (
    <Modal
      open={open}
      wide
      title={title}
      description={mode === 'income' ? t('officeIncome.formHint') : t('distributions.formHint')}
      submitLabel={busy === 'none' ? t('common.saving') : t('payments.saveDraft')}
      busy={busy !== null}
      onSubmit={() => save('none')}
      onClose={onClose}
      extraActions={
        secondStep !== 'none' && (
          <Button type="button" loading={busy === secondStep} disabled={busy !== null} onClick={() => save(secondStep)}>
            {secondStep === 'submit' ? t('payments.saveSubmit') : t('payments.savePost')}
          </Button>
        )
      }
    >
      {entry?.status === 'rejected' && entry.reject_comment && <Alert tone="warning">{t('payments.returnedWith', { comment: entry.reject_comment })}</Alert>}
      {error && !error.field && <Alert tone="error">{error.text}</Alert>}

      {mode === 'income' && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium text-ink-800">{t('office.field.type')}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {sortedTypes.map((it) => {
              const selected = type === it.code;
              const capital = it.code === 'capital';
              return (
                <label
                  key={it.code}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${capital ? 'sm:col-span-3' : ''} ${
                    selected ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-ink-200 hover:border-ink-300 hover:bg-ink-50'
                  }`}
                >
                  <input type="radio" name="office-income-type" className="mt-1 accent-brand-700" checked={selected} onChange={() => setType(it.code)} />
                  <span className="space-y-0.5">
                    <span className="block text-sm font-semibold text-ink-900">{typeLabel(it)}</span>
                    {capital && <span className="block text-xs leading-relaxed text-ink-600">{t('office.capitalHint')}</span>}
                  </span>
                </label>
              );
            })}
          </div>
          {errorFor('type') && <p className="text-sm text-red-700">{errorFor('type')}</p>}
        </fieldset>
      )}

      {mode === 'distribution' && partnerField}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('payments.field.date')} error={errorFor('date')}>
          {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        {mode === 'income' && needsPartner && partnerField}
      </div>

      <Field
        label={mode === 'income' ? t('office.field.receivingAccount') : t('office.field.payingAccount')}
        error={errorFor('account')}
        hint={accountOptions.length === 0 ? t('office.noAccounts') : undefined}
      >
        {(id, d, invalid) => (
          <SelectInput id={id} aria-describedby={d} invalid={invalid} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">{t('payments.chooseAccount')}</option>
            {accountOptions.map((a) => (
              <option key={a.account_id} value={a.account_id}>{`${a.name} (${a.currency}) - ${money(a.balance, a.currency)}`}</option>
            ))}
          </SelectInput>
        )}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={account ? t('office.field.amountIn', { currency: account.currency }) : t('office.field.amount')} error={errorFor('amount')}>
          {(id, d, invalid) => (
            <TextInput id={id} aria-describedby={d} invalid={invalid} inputMode="decimal" dir="ltr" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
          )}
        </Field>
        {needsRate && account && (
          <Field label={t('payments.field.rate')} error={errorFor('rate')} hint={t('payments.rateHint', { currency: account.currency, base: access.currency })}>
            {(id, d, invalid) => (
              <TextInput id={id} aria-describedby={d} invalid={invalid} inputMode="decimal" dir="ltr" value={rate} placeholder="0.00" onChange={(e) => setRate(e.target.value)} />
            )}
          </Field>
        )}
      </div>

      <OfficePreviewBox state={preview} baseCurrency={access.currency} />

      <Field label={t('payments.field.link')} optional error={errorFor('link')}>
        {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} type="url" dir="ltr" value={link} placeholder="https://" onChange={(e) => setLink(e.target.value)} />}
      </Field>
      <Field label={t('payments.field.notes')} optional error={errorFor('notes')}>
        {(id, d, invalid) => <TextArea id={id} aria-describedby={d} invalid={invalid} value={notes} onChange={(e) => setNotes(e.target.value)} />}
      </Field>
    </Modal>
  );
}
