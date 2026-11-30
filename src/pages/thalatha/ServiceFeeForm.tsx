import { Info, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Field, SelectInput, TextInput } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import { supabase } from '../../lib/supabase';
import type { Currency } from '../../types';
import { money, type BalanceAccount } from '../books/transfers/transfers';
import { EntryFormShell } from './EntryFormShell';
import { MONTH_PATTERN, monthList, type ClientCompany, type ServiceFeeReceipt } from './thalatha';

interface Hint {
  monthly_service_fee: string | null;
  service_fee_currency: Currency | null;
  paid_through: string | null;
  suggested_month: string | null;
}

const HINT_COLUMNS = 'monthly_service_fee:monthly_service_fee::text, service_fee_currency, paid_through, suggested_month';
const DUPLICATE = 'Month already recorded';

const PREFIXES: [string, string][] = [
  ['Company:', 'company'],
  ['Client company:', 'company'],
  ['Months:', 'months'],
  ['Month:', 'months'],
  [DUPLICATE, 'months'],
];

interface Props {
  open: boolean;
  thalathaId: string;
  entry: ServiceFeeReceipt | null;
  presetCompany: string | null;
  companies: ClientCompany[];
  accounts: BalanceAccount[];
  today: string;
  onClose: () => void;
  onChanged: () => void;
  onDone: (message: string) => void;
}

export function ServiceFeeForm({ open, thalathaId, entry, presetCompany, companies, accounts, today, onClose, onChanged, onDone }: Props) {
  const { t } = useI18n();
  const [companyId, setCompanyId] = useState('');
  const [months, setMonths] = useState<string[]>([]);
  const [start, setStart] = useState('');
  const [count, setCount] = useState(1);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hintError, setHintError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ company: string } | null>(null);
  const [amountPrefill, setAmountPrefill] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);

  useEffect(() => {
    if (!open) return;
    const list = [...(entry?.months ?? [])].sort();
    const company = entry?.client_company_id ?? presetCompany ?? '';
    setCompanyId(company);
    setMonths(list);
    setStart(list[0] ?? today.slice(0, 7));
    setCount(Math.max(1, list.length));
    setHint(null);
    setHintError(null);
    setAmountPrefill(null);
    setPrefill(!entry && company ? { company } : null);
    setDuplicate(!!entry?.confirm_duplicate_month);
    setConfirmDuplicate(!!entry?.confirm_duplicate_month);
  }, [open, entry, presetCompany, today]);

  useEffect(() => {
    if (!open || !companyId) {
      setHint(null);
      return;
    }
    let cancelled = false;
    setHintError(null);
    supabase
      .rpc('service_fee_hint', { p_client_company: companyId })
      .select(HINT_COLUMNS)
      .then(({ data, error }) => {
        if (cancelled) return;
        const row = Array.isArray(data) ? (data[0] as unknown as Hint | undefined) : undefined;
        if (error || !row) {
          setHint(null);
          return setHintError(error?.message ?? null);
        }
        setHint(row);
        if (prefill?.company !== companyId) return;
        setPrefill(null);
        if (row.monthly_service_fee) setAmountPrefill(row.monthly_service_fee);
        if (row.suggested_month && MONTH_PATTERN.test(row.suggested_month)) {
          setStart(row.suggested_month);
          setCount(1);
          setMonths([row.suggested_month]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, companyId, prefill]);

  const chooseCompany = (id: string) => {
    setCompanyId(id);
    setPrefill(id ? { company: id } : null);
  };

  const fillMonths = (from: string, n: number) => {
    setStart(from);
    setCount(n);
    if (MONTH_PATTERN.test(from)) setMonths(monthList(from, n));
  };

  return (
    <EntryFormShell
      open={open}
      title={entry ? t('serviceFees.editTitle') : t('serviceFees.addTitle')}
      description={t('serviceFees.formHint')}
      companyId={thalathaId}
      entry={entry}
      accounts={accounts}
      accountLabel={t('office.field.receivingAccount')}
      today={today}
      prefixes={PREFIXES}
      done={{ submitted: 'serviceFees.done.submitted', posted: 'serviceFees.done.posted' }}
      amountPrefill={amountPrefill}
      save={(v) =>
        supabase.rpc('save_service_fee_receipt', {
          ...v,
          p_client_company: companyId || null,
          p_months: months,
          p_confirm_duplicate: confirmDuplicate,
        })
      }
      onSaveError={(message) => {
        if (message.startsWith(DUPLICATE)) setDuplicate(true);
      }}
      onClose={onClose}
      onChanged={onChanged}
      onDone={onDone}
    >
      {(errorFor) => (
        <>
          <Field label={t('serviceFees.field.company')} error={errorFor('company')}>
            {(id, d, invalid) => (
              <SelectInput id={id} aria-describedby={d} invalid={invalid} value={companyId} onChange={(e) => chooseCompany(e.target.value)}>
                <option value="">{t('serviceFees.chooseCompany')}</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{`${c.code} - ${c.name}`}</option>
                ))}
              </SelectInput>
            )}
          </Field>

          {hint && (
            <p className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {t('serviceFees.hint', {
                  fee: hint.monthly_service_fee && hint.service_fee_currency ? money(hint.monthly_service_fee, hint.service_fee_currency) : '—',
                  through: hint.paid_through ?? t('serviceFees.nothingYet'),
                })}
              </span>
            </p>
          )}
          {hintError && <p dir="auto" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{hintError}</p>}

          <fieldset className="space-y-3 rounded-xl border border-ink-200 p-4">
            <legend className="px-1 text-sm font-medium text-ink-800">{t('serviceFees.field.months')}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('serviceFees.fromMonth')}>
                {(id, d) => <TextInput id={id} aria-describedby={d} type="month" dir="ltr" value={start} onChange={(e) => fillMonths(e.target.value, count)} />}
              </Field>
              <Field label={t('serviceFees.monthCount')}>
                {(id, d) => (
                  <SelectInput id={id} aria-describedby={d} value={String(count)} onChange={(e) => fillMonths(start, Number(e.target.value))}>
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            </div>
            {months.length > 0 ? (
              <ul className="flex flex-wrap gap-2" aria-label={t('serviceFees.field.months')}>
                {months.map((m) => (
                  <li key={m} className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 py-1 ps-3 pe-1 text-sm font-medium tabular-nums text-brand-800">
                    <span dir="ltr">{m}</span>
                    <button
                      type="button"
                      aria-label={t('serviceFees.removeMonth', { month: m })}
                      onClick={() => setMonths((list) => list.filter((x) => x !== m))}
                      className="rounded-full p-0.5 text-brand-600 transition-colors hover:bg-brand-100 hover:text-brand-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-500">{t('serviceFees.noMonths')}</p>
            )}
            {errorFor('months') && <p dir="auto" className="text-sm text-red-700">{errorFor('months')}</p>}
            {duplicate && (
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-amber-600" checked={confirmDuplicate} onChange={(e) => setConfirmDuplicate(e.target.checked)} />
                <span>{t('serviceFees.notDuplicate')}</span>
              </label>
            )}
          </fieldset>
        </>
      )}
    </EntryFormShell>
  );
}
