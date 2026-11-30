import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, Badge, Card } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { trimZeros } from '../../../lib/decimal';
import { formatDate } from '../../../lib/dates';
import type { BooksAccess, CashAccount } from '../books';
import { EntryActions, EntryStatusBadge } from '../entries/EntryActions';
import { EntryJournalSection, EntryTimeline, useEntryTrail } from '../entries/EntryTrail';
import { money } from '../transfers/transfers';
import { INCOME_TYPE_LABEL, safeWebLink, type OfficeEntry, type OfficeEntryMode } from './office';

interface Props {
  entry: OfficeEntry;
  mode: OfficeEntryMode;
  access: BooksAccess;
  accounts: CashAccount[];
  onBack: () => void;
  onEdit: () => void;
  onDone: (message: string) => void;
  onError: (message: string) => void;
}

export function OfficeEntryDetail({ entry: e, mode, access, accounts, onBack, onEdit, onDone, onError }: Props) {
  const { t, lang } = useI18n();
  const trail = useEntryTrail(e, access.companyId);
  const amount = (value: string, currency = access.currency) => <span dir="ltr" className="tabular-nums">{money(value, currency)}</span>;
  const link = safeWebLink(e.receipt_link);
  const typeLabel = mode === 'distribution' ? t('distributions.kind') : e.income_type && INCOME_TYPE_LABEL[e.income_type] ? t(INCOME_TYPE_LABEL[e.income_type]) : (e.income_type_name ?? '');
  const kind = mode === 'income' ? 'officeIncome' : 'distribution';

  return (
    <div className="animate-fade-in space-y-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 transition-colors hover:text-brand-700">
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
        {mode === 'income' ? t('officeIncome.backToList') : t('distributions.backToList')}
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <EntryStatusBadge status={e.status} />
            <Badge tone={e.income_type === 'capital' ? 'gold' : 'brand'}>{typeLabel}</Badge>
            <span className="text-sm text-ink-500">{formatDate(e.entry_date, lang)}</span>
          </div>
          <h2 className="text-2xl font-semibold text-ink-900">{amount(e.amount, e.currency)}</h2>
          <p dir="auto" className="text-sm text-ink-600">{[e.partner_name, e.account_name].filter(Boolean).join(' - ')}</p>
        </div>
        <EntryActions entry={e} kind={kind} onEdit={onEdit} onDone={onDone} onError={onError} />
      </div>

      {e.status === 'rejected' && e.reject_comment && <Alert tone="warning">{t('payments.returnedWith', { comment: e.reject_comment })}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="p-5 sm:p-6">
          <h3 className="mb-4 text-sm font-semibold text-ink-900">{t('office.details')}</h3>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {mode === 'income' && <Item label={t('office.field.type')}>{typeLabel}</Item>}
            <Item label={t('payments.field.date')}>{formatDate(e.entry_date, lang)}</Item>
            {(mode === 'distribution' || e.partner_name) && <Item label={t('office.field.partner')}>{e.partner_name || '-'}</Item>}
            <Item label={mode === 'income' ? t('office.field.receivingAccount') : t('office.field.payingAccount')}>{`${e.account_name} (${e.currency})`}</Item>
            <Item label={t('office.field.amount')}>{amount(e.amount, e.currency)}</Item>
            {e.currency !== access.currency && (
              <>
                <Item label={t('payments.field.rate')}><span dir="ltr">{`1 ${e.currency} = ${trimZeros(e.rate)} ${access.currency}`}</span></Item>
                <Item label={t('office.baseAmount', { currency: access.currency })}>{amount(e.base_amount)}</Item>
              </>
            )}
            <Item label={t('payments.field.link')}>
              {link ? (
                <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                  {t('payments.openReceipt')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                e.receipt_link || '-'
              )}
            </Item>
            <div className="sm:col-span-2">
              <Item label={t('payments.field.notes')}><span className="whitespace-pre-line">{e.notes || '-'}</span></Item>
            </div>
          </dl>
          {e.income_type === 'capital' && <p className="mt-5 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900">{t('office.capitalHint')}</p>}
        </Card>
        <EntryTimeline entry={e} trail={trail} />
      </div>

      <EntryJournalSection trail={trail} access={access} accounts={accounts} />
    </div>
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
