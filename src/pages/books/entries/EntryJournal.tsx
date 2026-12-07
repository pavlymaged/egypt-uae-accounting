import { BookOpenCheck } from 'lucide-react';
import { Card } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import { trimZeros } from '../../../lib/decimal';
import { formatDate } from '../../../lib/dates';
import { formatNumber } from '../../../lib/money';
import type { Currency } from '../../../types';
import { INCOME_TYPE_LABEL } from '../office/office';
import { sumText, type JournalLine } from './entries';

interface Props {
  lines: JournalLine[];
  cashName: Map<string, string>;
  itemName?: Map<string, string>;
  custodyName?: Map<string, string>;
  baseCurrency: Currency;
}

export function EntryJournal({ lines, cashName, itemName, custodyName, baseCurrency }: Props) {
  const { t } = useI18n();
  const groups = new Map<string, JournalLine[]>();
  for (const l of lines) groups.set(l.journal_id, [...(groups.get(l.journal_id) ?? []), l]);
  const journals = [...groups.values()]
    .map((group) => group.sort((a, b) => a.line_no - b.line_no))
    .sort((a, b) => Number(a[0].is_reversal) - Number(b[0].is_reversal) || a[0].journal_date.localeCompare(b[0].journal_date));

  return (
    <Card>
      <div className="flex items-center gap-2 border-b border-ink-200 px-5 py-4">
        <BookOpenCheck className="h-4 w-4 text-brand-700" />
        <h3 className="text-sm font-semibold text-ink-900">{t('payments.journal.title')}</h3>
      </div>
      {journals.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-500">{t('payments.journal.notPosted')}</p>
      ) : (
        <div className="divide-y divide-ink-200">
          {journals.map((group) => (
            <JournalTable key={group[0].journal_id} lines={group} cashName={cashName} itemName={itemName} custodyName={custodyName} baseCurrency={baseCurrency} />
          ))}
        </div>
      )}
    </Card>
  );
}

function JournalTable({ lines, cashName, itemName, custodyName, baseCurrency }: Props) {
  const { t, lang } = useI18n();
  const first = lines[0];
  const debit = sumText(lines.filter((l) => l.side === 'debit').map((l) => l.base_amount));
  const credit = sumText(lines.filter((l) => l.side === 'credit').map((l) => l.base_amount));

  const accountLabel = (key: string) => {
    const [kind, ...rest] = key.split(':');
    const code = rest.join(':');
    const engineer = kind === 'CASH' ? custodyName?.get(code) : undefined;
    if (engineer) return t('claims.journal.custody', { name: engineer });
    if (kind === 'CASH') return t('payments.journal.cash', { name: cashName.get(code) ?? code });
    if (kind === 'FUND') return t('payments.journal.fund', { code });
    if (key === 'EQ:OPENING') return t('opening.journal.equity');
    if (key === 'REV:MGMT_FEE') return t('payments.journal.feeRevenue');
    if (key === 'REV:FX') return t('transfers.journal.fx');
    if (key === 'REV:COMMISSION') return t('vendorPayments.journal.commission');
    if (key === 'EXP:ABSORBED') return t('vendorPayments.journal.absorbed');
    if (key.startsWith('REV:OFFICE:')) {
      const type = key.slice('REV:OFFICE:'.length);
      return t('office.journal.income', { type: INCOME_TYPE_LABEL[type] ? t(INCOME_TYPE_LABEL[type]) : type });
    }
    if (key.startsWith('EQ:CAPITAL:')) return t('office.journal.capital', { code: key.slice('EQ:CAPITAL:'.length) });
    if (key.startsWith('EQ:DISTRIBUTION:')) return t('office.journal.distribution', { code: key.slice('EQ:DISTRIBUTION:'.length) });
    if (key.startsWith('EXP:OFFICE:')) {
      const item = key.slice('EXP:OFFICE:'.length);
      const name = itemName?.get(item);
      return t('expenses.journal.office', { item: name ? `${item} ${name}` : item });
    }
    return key;
  };

  return (
    <div className="p-5">
      <p className="mb-3 text-sm font-medium text-ink-800">
        {first.is_reversal ? t('payments.journal.reversal') : t('payments.journal.original')}
        <span className="ms-2 font-normal text-ink-500">{formatDate(first.journal_date, lang)}</span>
      </p>
      <div className="overflow-x-auto rounded-lg border border-ink-200">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-ink-200 bg-ink-50/60 text-xs font-medium uppercase tracking-wide text-ink-500">
              <th className="px-3 py-2.5 text-start">{t('payments.journal.account')}</th>
              <th className="px-3 py-2.5 text-start">{t('payments.journal.side')}</th>
              <th className="px-3 py-2.5 text-end">{t('payments.field.amount')}</th>
              <th className="px-3 py-2.5 text-end">{t('payments.field.rate')}</th>
              <th className="px-3 py-2.5 text-end">{t('payments.journal.baseAmount', { currency: baseCurrency })}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {lines.map((l) => (
              <tr key={l.line_no}>
                <td className="px-3 py-2.5">
                  <p className="font-medium text-ink-900">{accountLabel(l.account_key)}</p>
                  {l.memo && <p dir="auto" className="text-xs text-ink-500">{l.memo}</p>}
                </td>
                <td className="px-3 py-2.5 text-ink-700">{l.side === 'debit' ? t('payments.journal.debit') : t('payments.journal.credit')}</td>
                <td dir="ltr" className="px-3 py-2.5 text-end tabular-nums text-ink-900 rtl:text-start">{`${formatNumber(l.amount, l.currency)} ${l.currency}`}</td>
                <td dir="ltr" className="px-3 py-2.5 text-end tabular-nums text-ink-600 rtl:text-start">{trimZeros(l.rate)}</td>
                <td dir="ltr" className="px-3 py-2.5 text-end tabular-nums text-ink-900 rtl:text-start">{formatNumber(l.base_amount, baseCurrency)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-ink-200 bg-ink-50/60 text-sm">
              <td colSpan={5} className="px-3 py-2.5">
                <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 font-medium text-ink-800">
                  <span>{t('payments.journal.totalDebit')}: <span dir="ltr" className="tabular-nums">{debit === null ? '-' : `${formatNumber(debit, baseCurrency)} ${baseCurrency}`}</span></span>
                  <span>{t('payments.journal.totalCredit')}: <span dir="ltr" className="tabular-nums">{credit === null ? '-' : `${formatNumber(credit, baseCurrency)} ${baseCurrency}`}</span></span>
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
