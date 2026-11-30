import { useEffect, useMemo, useState } from 'react';
import { Field, SelectInput, TextArea } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import { supabase } from '../../lib/supabase';
import type { BalanceAccount } from '../books/transfers/transfers';
import { EntryFormShell } from './EntryFormShell';
import { categoryName, type ExpenseCategory, type ThalathaExpense } from './thalatha';

const PREFIXES: [string, string][] = [
  ['Category:', 'category'],
  ['Description:', 'description'],
];

interface Props {
  open: boolean;
  thalathaId: string;
  entry: ThalathaExpense | null;
  categories: ExpenseCategory[];
  accounts: BalanceAccount[];
  today: string;
  onClose: () => void;
  onChanged: () => void;
  onDone: (message: string) => void;
}

export function ThalathaExpenseForm({ open, thalathaId, entry, categories, accounts, today, onClose, onChanged, onDone }: Props) {
  const { t, lang } = useI18n();
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    setCategory(entry?.category_code ?? '');
    setDescription(entry?.description ?? '');
  }, [open, entry]);

  const saved = entry?.category_code;
  const options = useMemo(() => categories.filter((c) => c.is_active || c.code === saved), [categories, saved]);

  return (
    <EntryFormShell
      open={open}
      title={entry ? t('thalathaExpenses.editTitle') : t('thalathaExpenses.addTitle')}
      description={t('thalathaExpenses.formHint')}
      companyId={thalathaId}
      entry={entry}
      accounts={accounts}
      accountLabel={t('office.field.payingAccount')}
      today={today}
      prefixes={PREFIXES}
      done={{ submitted: 'thalathaExpenses.done.submitted', posted: 'thalathaExpenses.done.posted' }}
      save={(v) => supabase.rpc('save_thalatha_expense', { ...v, p_category: category || null, p_description: description.trim() })}
      onClose={onClose}
      onChanged={onChanged}
      onDone={onDone}
    >
      {(errorFor) => (
        <>
          <Field label={t('thalathaExpenses.field.category')} error={errorFor('category')}>
            {(id, d, invalid) => (
              <SelectInput id={id} aria-describedby={d} invalid={invalid} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t('thalathaExpenses.chooseCategory')}</option>
                {options.map((c) => (
                  <option key={c.code} value={c.code}>{categoryName(lang, c.name_en, c.name_ar)}</option>
                ))}
              </SelectInput>
            )}
          </Field>
          <Field label={t('thalathaExpenses.field.description')} error={errorFor('description')} hint={t('thalathaExpenses.descriptionHint')}>
            {(id, d, invalid) => <TextArea id={id} aria-describedby={d} invalid={invalid} rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
        </>
      )}
    </EntryFormShell>
  );
}
