import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Feedback';
import { Field, SelectInput, TextArea, TextInput } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { useI18n } from '../../../i18n/I18nProvider';
import { toUnits } from '../../../lib/decimal';
import { numberText } from '../../../lib/money';
import { matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import { CURRENCIES, type Currency } from '../../../types';
import { dbErrorText, fieldFromMessage, type BooksAccess } from '../books';
import { money, type BalanceAccount } from '../transfers/transfers';
import type { Engagement } from '../vendors/vendors';
import { useVendorPaymentPreview, VendorPaymentPreviewBox, type VendorPreviewInput } from './VendorPaymentPreview';
import type { VendorPayment } from './vendorPayments';
import { notifyWorkDone } from '../../work/workSignal';

type FormField = 'engagement' | 'date' | 'client' | 'office' | 'account' | 'currency' | 'rate' | 'notes' | 'link';

const PREFIXES: [string, FormField][] = [
  ['Vendor code:', 'engagement'],
  ['Vendor:', 'engagement'],
  ['Date:', 'date'],
  ['Client amount:', 'client'],
  ['Office amount:', 'office'],
  ['Paying account:', 'account'],
  ['Currency:', 'currency'],
  ['Exchange rate:', 'rate'],
  ['Notes:', 'notes'],
  ['Receipt link:', 'link'],
];

type Next = 'none' | 'submit' | 'post';

interface Props {
  open: boolean;
  access: BooksAccess;
  payment: VendorPayment | null;
  presetEngagement: string | null;
  engagements: Engagement[];
  accounts: BalanceAccount[];
  today: string;
  onClose: () => void;
  onSaved: (entryId: string, message: string, refused?: boolean) => void;
}

const isNumberText = (v: string) => v !== '' && toUnits(v, 20) !== null;
const isAboveZero = (v: string) => {
  const units = v === '' ? null : toUnits(v, 20);
  return units !== null && units > 0n;
};

export function VendorPaymentForm({ open, access, payment, presetEngagement, engagements, accounts, today, onClose, onSaved }: Props) {
  const { t } = useI18n();
  const [entryId, setEntryId] = useState<string | null>(null);
  const [engagementId, setEngagementId] = useState('');
  const [search, setSearch] = useState('');
  const [date, setDate] = useState('');
  const [refund, setRefund] = useState(false);
  const [client, setClient] = useState('');
  const [office, setOffice] = useState('');
  const [accountId, setAccountId] = useState('');
  const [currency, setCurrency] = useState<Currency>(access.currency);
  const [rate, setRate] = useState('');
  const [okNoQuotation, setOkNoQuotation] = useState(false);
  const [okOverVendor, setOkOverVendor] = useState(false);
  const [okOverClient, setOkOverClient] = useState(false);
  const [okDuplicate, setOkDuplicate] = useState(false);
  const [notes, setNotes] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<Next | null>(null);
  const [error, setError] = useState<{ field: FormField | null; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const p = payment;
    setEntryId(p?.entry_id ?? null);
    setEngagementId(p?.engagement_id ?? presetEngagement ?? '');
    setSearch('');
    setDate(p?.entry_date ?? today);
    setRefund(p?.is_refund ?? false);
    setClient(p?.client_amount ?? '');
    setOffice(p?.office_amount ?? '');
    setAccountId(p?.account_id ?? '');
    setCurrency(p?.currency ?? access.currency);
    setRate(p && p.currency !== access.currency ? (p.rate ?? '') : '');
    setOkNoQuotation(p?.confirm_no_quotation ?? false);
    setOkOverVendor(p?.confirm_overpay_vendor ?? false);
    setOkOverClient(p?.confirm_overpay_client ?? false);
    setOkDuplicate(p?.confirm_duplicate ?? false);
    setNotes(p?.notes ?? '');
    setLink(p?.receipt_link ?? '');
    setError(null);
    setBusy(null);
  }, [open, payment, presetEngagement, today, access.currency]);

  const savedEngagement = payment?.engagement_id;
  const engagementOptions = useMemo(
    () =>
      engagements.filter(
        (e) =>
          ((e.is_active && e.vendor_active) || e.engagement_id === savedEngagement) &&
          (e.engagement_id === engagementId || matchesQuery(search, [e.vendor_code, e.vendor_name, e.project_code, e.project_name])),
      ),
    [engagements, savedEngagement, engagementId, search],
  );
  const savedAccount = payment?.account_id;
  const accountOptions = useMemo(() => accounts.filter((a) => a.is_active || a.account_id === savedAccount), [accounts, savedAccount]);

  const clientText = numberText(client);
  const officeText = numberText(office);
  const paysVendor = isAboveZero(officeText);
  const account = paysVendor ? (accountOptions.find((a) => a.account_id === accountId) ?? null) : null;
  const effectiveCurrency: Currency = account ? account.currency : currency;
  const needsRate = effectiveCurrency !== access.currency;
  const rateText = needsRate ? numberText(rate) : '';

  const previewInput: VendorPreviewInput | null =
    engagementId && date && isNumberText(clientText) && isNumberText(officeText) && (!needsRate || isNumberText(rateText))
      ? {
          companyId: access.companyId,
          entryId,
          engagementId,
          date,
          accountId: account?.account_id ?? null,
          currency: effectiveCurrency,
          client: clientText,
          office: officeText,
          rate: rateText || null,
          refund,
        }
      : null;
  const preview = useVendorPaymentPreview(previewInput);
  const row = preview.kind === 'ready' ? preview.row : null;
  const needsNoQuotation = !!row?.needs_no_quotation_confirmation;
  const needsOverVendor = !!row?.needs_overpay_vendor_confirmation;
  const needsOverClient = !!row?.needs_overpay_client_confirmation;
  const needsDuplicate = !!row?.is_duplicate;

  const secondStep: Next = access.selfService ? (access.canPost ? 'post' : 'none') : 'submit';

  async function save(next: Next) {
    const checks: [FormField, string][] = [['client', clientText], ['office', officeText], ['rate', rateText]];
    const bad = checks.find(([, v]) => v !== '' && toUnits(v, 20) === null);
    if (bad) return setError({ field: bad[0], text: t('payments.err.number') });
    setBusy(next);
    setError(null);
    const { data, error: saveError } = await supabase.rpc('save_vendor_payment', {
      p_company: access.companyId,
      p_entry: entryId,
      p_engagement: engagementId || null,
      p_date: date || null,
      p_account: account?.account_id ?? null,
      p_currency: effectiveCurrency,
      p_client: clientText || null,
      p_office: officeText || null,
      p_rate: rateText || null,
      p_refund: refund,
      p_confirm_no_quotation: needsNoQuotation && okNoQuotation,
      p_confirm_overpay_vendor: needsOverVendor && okOverVendor,
      p_confirm_overpay_client: needsOverClient && okOverClient,
      p_confirm_duplicate: needsDuplicate && okDuplicate,
      p_notes: notes.trim(),
      p_receipt_link: link.trim(),
    });
    if (saveError || typeof data !== 'string') {
      setBusy(null);
      const text = dbErrorText(saveError, t);
      return setError({ field: fieldFromMessage(text, PREFIXES), text });
    }
    if (next === 'none') {
      setBusy(null);
      notifyWorkDone(null);
      return onSaved(data, t('payments.savedDraft'));
    }
    const { error: nextError } = await supabase.rpc(next === 'submit' ? 'submit_entry' : 'post_entry', { p_entry: data });
    setBusy(null);
    if (nextError) {
      notifyWorkDone(null);
      return onSaved(data, t('payments.nextRefused', { message: dbErrorText(nextError, t) }), true);
    }
    const doneText = t(next === 'submit' ? 'vendorPayments.done.submitted' : 'vendorPayments.done.posted');
    onSaved(data, doneText);
    notifyWorkDone(doneText);
  }

  const errorFor = (field: FormField) => (error?.field === field ? error.text : null);
  const numberInput = (value: string, set: (v: string) => void) => (id: string, d: string | undefined, invalid: boolean) => (
    <TextInput id={id} aria-describedby={d} invalid={invalid} inputMode="decimal" dir="ltr" value={value} placeholder="0.00" onChange={(e) => set(e.target.value)} />
  );

  return (
    <Modal
      open={open}
      wide
      title={entryId ? t('vendorPayments.editTitle') : t('vendorPayments.addTitle')}
      description={t('vendorPayments.formHint')}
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
      {payment?.status === 'rejected' && payment.reject_comment && <Alert tone="warning">{t('payments.returnedWith', { comment: payment.reject_comment })}</Alert>}
      {error && !error.field && <Alert tone="error">{error.text}</Alert>}

      <Field label={t('vendorPayments.field.vendorCode')} error={errorFor('engagement')}>
        {(id, d, invalid) => (
          <div className="space-y-2">
            <TextInput type="search" aria-label={t('vendorPayments.searchVendorCode')} placeholder={t('vendorPayments.searchVendorCode')} value={search} onChange={(e) => setSearch(e.target.value)} />
            <SelectInput id={id} aria-describedby={d} invalid={invalid} value={engagementId} onChange={(e) => setEngagementId(e.target.value)}>
              <option value="">{engagementOptions.length ? t('vendorPayments.chooseVendorCode') : t('books.noMatch')}</option>
              {engagementOptions.map((e) => (
                <option key={e.engagement_id} value={e.engagement_id}>{`${e.vendor_code} - ${e.vendor_name} (${e.project_code})`}</option>
              ))}
            </SelectInput>
          </div>
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('payments.field.date')} error={errorFor('date')}>
          {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <label className="flex cursor-pointer items-start gap-3 self-end rounded-xl border border-ink-200 p-3 text-sm transition-colors hover:border-ink-300">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={refund} onChange={(e) => setRefund(e.target.checked)} />
          <span>
            <span className="block font-medium text-ink-900">{t('vendorPayments.field.refund')}</span>
            <span className="block text-xs text-ink-600">{t('vendorPayments.refundHint')}</span>
          </span>
        </label>
      </div>

      <div className="space-y-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('vendorPayments.field.client')} hint={t('vendorPayments.clientHint')} error={errorFor('client')}>
            {numberInput(client, setClient)}
          </Field>
          <Field label={t('vendorPayments.field.office')} hint={t('vendorPayments.officeHint')} error={errorFor('office')}>
            {numberInput(office, setOffice)}
          </Field>
        </div>
        <p className="text-xs leading-relaxed text-ink-500">{t('vendorPayments.amountsHint')}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {paysVendor && (
          <Field label={t('vendorPayments.field.account')} error={errorFor('account')}>
            {(id, d, invalid) => (
              <SelectInput id={id} aria-describedby={d} invalid={invalid} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">{t('payments.chooseAccount')}</option>
                {accountOptions.map((a) => (
                  <option key={a.account_id} value={a.account_id}>{`${a.name} (${a.currency}) - ${money(a.balance, a.currency)}`}</option>
                ))}
              </SelectInput>
            )}
          </Field>
        )}
        <Field label={t('payments.field.currency')} error={errorFor('currency')}>
          {(id, d, invalid) =>
            account ? (
              <TextInput id={id} aria-describedby={d} dir="ltr" value={account.currency} readOnly className="bg-ink-50" />
            ) : (
              <SelectInput id={id} aria-describedby={d} invalid={invalid} dir="ltr" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SelectInput>
            )
          }
        </Field>
        {needsRate && (
          <Field label={t('payments.field.rate')} hint={t('payments.rateHint', { currency: effectiveCurrency, base: access.currency })} error={errorFor('rate')}>
            {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} inputMode="decimal" dir="ltr" value={rate} placeholder="0.00" onChange={(e) => setRate(e.target.value)} />}
          </Field>
        )}
      </div>

      <VendorPaymentPreviewBox state={preview} refund={refund} fallbackCurrency={effectiveCurrency} />

      {(needsNoQuotation || needsOverVendor || needsOverClient || needsDuplicate) && (
        <div className="space-y-2">
          {needsNoQuotation && <Check checked={okNoQuotation} onChange={setOkNoQuotation} label={t('vendorPayments.confirm.noQuotation')} hint={t('vendorPayments.preview.noQuotation')} />}
          {needsOverVendor && (
            <Check
              checked={okOverVendor}
              onChange={setOkOverVendor}
              label={t(refund ? 'vendorPayments.confirm.overRefund' : 'vendorPayments.confirm.overVendor')}
              hint={t(refund ? 'vendorPayments.confirm.overRefundHint' : 'vendorPayments.confirm.overVendorHint')}
            />
          )}
          {needsOverClient && <Check checked={okOverClient} onChange={setOkOverClient} label={t('vendorPayments.confirm.overClient')} hint={t('vendorPayments.confirm.overClientHint')} />}
          {needsDuplicate && <Check checked={okDuplicate} onChange={setOkDuplicate} label={t('vendorPayments.confirm.duplicate')} hint={t('vendorPayments.confirm.duplicateHint')} />}
        </div>
      )}

      <Field label={t('payments.field.notes')} optional error={errorFor('notes')}>
        {(id, d, invalid) => <TextArea id={id} aria-describedby={d} invalid={invalid} dir="auto" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}
      </Field>
      <Field label={t('payments.field.link')} optional error={errorFor('link')}>
        {(id, d, invalid) => <TextInput id={id} aria-describedby={d} invalid={invalid} type="url" dir="ltr" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}
      </Field>
    </Modal>
  );
}

function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-amber-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="space-y-0.5">
        <span className="block font-semibold text-amber-900">{label}</span>
        <span className="block text-amber-800">{hint}</span>
      </span>
    </label>
  );
}
