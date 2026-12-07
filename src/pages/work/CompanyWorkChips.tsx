import { Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n/I18nProvider';
import { SECTIONS, SECTION_CHIP, sumTotals } from './work';
import { useWork } from './WorkProvider';

/**
 * On a company's page: how much waits for the signed-in person in this company.
 * One chip opens the inbox on this company; four small ones open it on one section of this company.
 * The numbers are the database's own (my_work_counts).
 */
export function CompanyWorkChips({ companyId }: { companyId: string }) {
  const { t } = useI18n();
  const work = useWork();
  if (work.state.status !== 'ready') return null;

  const totals = work.forCompany(companyId);
  const all = sumTotals(totals);
  const base = `/my-work?${new URLSearchParams({ company: companyId })}`;

  return (
    <div aria-label={t('work.chips.aria')} role="group" className="mb-6 flex flex-wrap items-center gap-2">
      <Link
        to={base}
        className={`inline-flex min-h-[2rem] items-center gap-2 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
          all > 0 ? 'bg-brand-700 text-white ring-brand-700 hover:bg-brand-800' : 'bg-white text-ink-700 ring-ink-200 hover:bg-ink-50'
        }`}
      >
        <Inbox className="h-4 w-4" />
        {t('work.title')}
        <span className={`rounded-full px-1.5 text-xs tabular-nums ${all > 0 ? 'bg-white/20' : 'bg-ink-100 text-ink-600'}`}>{all}</span>
      </Link>
      {SECTIONS.map((section) => (
        <Link
          key={section}
          to={`${base}&section=${section}`}
          className={`inline-flex min-h-[2rem] items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ring-1 ring-inset transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
            totals[section] > 0 ? 'bg-brand-50 text-brand-800 ring-brand-200 hover:bg-brand-100' : 'bg-white text-ink-500 ring-ink-200 hover:bg-ink-50'
          }`}
        >
          {t(SECTION_CHIP[section])}
          <span className="tabular-nums">{totals[section]}</span>
        </Link>
      ))}
    </div>
  );
}
