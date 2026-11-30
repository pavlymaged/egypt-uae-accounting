import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, Badge, Card } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { trimZeros } from '../../../lib/decimal';
import { formatDate } from '../../../lib/dates';
import type { BooksAccess, CashAccount } from '../books';
import { EntryActions, EntryStatusBadge } from '../entries/EntryActions';
import { EntryJournalSection, EntryTimeline, useEntryTrail } from '../entries/EntryTrail';
import { absText, isNegativeText, money } from '../transfers/transfers';
import { isPaymentKind, KIND_LABEL, KIND_TONE, safeWebLink, type VendorPayment } from './vendorPayments';

interface Props {
  payment: VendorPayment;
  access: BooksAccess;
  accounts: CashAccount[];
  onBack: () => void;
  onEdit: () => void;
  onDone: (message: string) => void;
  onError: (message: string) => void;
}

export function VendorPaymentDetail({ payment: p, access, accounts, onBack, onEdit, onDone, onError }: Props) {
  const { t, lang } = useI18n();
  const trail = useEntryTrail(p, access.companyId);
  const amount = (value: string | null, currency = p.currency) => <span dir="ltr" className="tabular-nums">{value === null ? '-' : money(value, currency)}</span>;
  const link = safeWebLink(p.receipt_link);
  const kind = isPaymentKind(p.kind) ? p.kind : null;
  const absorbed = isNegativeText(p.commission);
  const foreign = p.currency !== access.currency;

  return (
    <div className="animate-fade-in space-y-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 transition-colors hover:text-brand-700">
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
        {t('vendorPayments.backToList')}
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <EntryStatusBadge status={p.status} />
            <Badge tone={kind ? KIND_TONE[kind] : 'neutral'}>{kind ? t(KIND_LABEL[kind]) : p.kind}</Badge>
            {p.is_refund && <Badge tone="sky">{t('vendorPayments.refund')}</Badge>}
            <span className="text-sm text-ink-500">{formatDate(p.entry_date, lang)}</span>
          </div>
          <h2 className="flex flex-wrap items-baseline gap-2 text-2xl font-semibold text-ink-900">
            <span dir="ltr" className="font-mono text-lg text-brand-700">{p.vendor_code}</span>
            <span dir="auto">{p.vendor_name}</span>
          </h2>
          <p className="text-sm text-ink-600" dir="auto">{`${p.project_code} - ${p.project_name}`}</p>
        </div>
        <EntryActions entry={p} kind="vendorPayment" onEdit={onEdit} onDone={onDone} onError={onError} />
      </div>

      {p.status === 'rejected' && p.reject_comment && <Alert tone="warning">{t('payments.returnedWith', { comment: p.reject_comment })}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h3 className="mb-4 text-sm font-semibold text-ink-900">{t('payments.details')}</h3>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Item label={t('vendorPayments.field.vendorCode')}>{`${p.vendor_code} - ${p.vendor_name}`}</Item>
              <Item label={t('payments.field.date')}>{formatDate(p.entry_date, lang)}</Item>
              <Item label={t('vendorPayments.field.client')}>{amount(p.client_amount)}</Item>
              <Item label={t('vendorPayments.field.office')}>{amount(p.office_amount)}</Item>
              <Item label={absorbed ? t('vendorPayments.absorbedLabel') : t('vendorPayments.commission')}>{amount(absorbed ? absText(p.commission) : p.commission)}</Item>
              <Item label={t('vendorPayments.field.account')}>{p.account_name ? `${p.account_name} (${p.currency})` : '-'}</Item>
              <Item label={t('payments.field.currency')}><span dir="ltr">{p.currency}</span></Item>
              {foreign && <Item label={t('payments.field.rate')}><span dir="ltr">{p.rate ? `1 ${p.currency} = ${trimZeros(p.rate)} ${access.currency}` : '-'}</span></Item>}
              {foreign && <Item label={t('vendorPayments.clientBase', { currency: access.currency })}>{amount(p.client_base, access.currency)}</Item>}
              {foreign && <Item label={t('vendorPayments.officeBase', { currency: access.currency })}>{amount(p.office_base, access.currency)}</Item>}
              <Item label={t('vendorPayments.field.refund')}>{p.is_refund ? t('transfers.confirmedYes') : t('transfers.confirmedNo')}</Item>
              <Item label={t('payments.field.link')}>
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                    {t('payments.openReceipt')}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  p.receipt_link || '-'
                )}
              </Item>
              <div className="sm:col-span-2">
                <Item label={t('payments.field.notes')}><span className="whitespace-pre-line">{p.notes || '-'}</span></Item>
              </div>
            </dl>
          </Card>

          <Card className="p-5 sm:p-6">
            <h3 className="mb-1 text-sm font-semibold text-ink-900">{t('vendorPayments.confirmations')}</h3>
            <p className="mb-4 text-xs text-ink-500">{t('vendorPayments.confirmationsHint')}</p>
            <ul className="space-y-2 text-sm">
              <ConfirmRow on={p.confirm_no_quotation} label={t('vendorPayments.badge.noQuotation')} />
              <ConfirmRow on={p.confirm_overpay_vendor} label={t('vendorPayments.badge.overVendor')} />
              <ConfirmRow on={p.confirm_overpay_client} label={t('vendorPayments.badge.overClient')} />
              <ConfirmRow on={p.confirm_duplicate} label={t('vendorPayments.badge.duplicate')} />
            </ul>
          </Card>
        </div>
        <EntryTimeline entry={p} trail={trail} />
      </div>

      <EntryJournalSection trail={trail} access={access} accounts={accounts} />
    </div>
  );
}

function ConfirmRow({ on, label }: { on: boolean; label: string }) {
  const { t } = useI18n();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-ink-700">{label}</span>
      <Badge tone={on ? 'warning' : 'neutral'}>{on ? t('transfers.confirmedYes') : t('transfers.confirmedNo')}</Badge>
    </li>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</dt>
      <dd dir="auto" className="text-sm text-ink-900">{children}</dd>
    </div>
  );
}
