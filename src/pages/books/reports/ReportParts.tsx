import type { ReactNode } from 'react';
import { SelectInput, TextInput } from '../../../components/ui/Field';
import { useI18n } from '../../../i18n/I18nProvider';
import type { Currency } from '../../../types';
import { isNegativeText, money } from '../transfers/transfers';
import type { ProjectChoice } from './reports';

export function ReportIntro({ text, actions }: { text: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <p className="max-w-3xl text-sm leading-relaxed text-ink-600">{text}</p>
      {actions && <div className="flex shrink-0 flex-wrap items-start gap-2">{actions}</div>}
    </div>
  );
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium uppercase tracking-wide text-ink-500">
      {label}
      {children}
    </label>
  );
}

export function DateFilter({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <FilterField label={label}>
      <TextInput type="date" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} className="w-full sm:w-44" />
    </FilterField>
  );
}

export function ProjectFilter({ projects, value, onChange }: { projects: ProjectChoice[]; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <FilterField label={t('reports.filter.project')}>
      <SelectInput value={value} onChange={(e) => onChange(e.target.value)} className="w-full sm:w-56">
        <option value="">{t('vendors.allProjects')}</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>{`${p.code} - ${p.name}`}</option>
        ))}
      </SelectInput>
    </FilterField>
  );
}

export function Amount({ value, currency, strong = false }: { value: string | null | undefined; currency: Currency; strong?: boolean }) {
  return (
    <span dir="ltr" className={`whitespace-nowrap tabular-nums ${strong ? 'font-semibold' : ''} ${isNegativeText(value) ? 'text-red-700' : 'text-ink-900'}`}>
      {money(value, currency)}
    </span>
  );
}
