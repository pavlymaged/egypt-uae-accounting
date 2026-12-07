import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '../../components/ui/Feedback';
import { useI18n } from '../../i18n/I18nProvider';
import { SECTION_TITLE, type Section } from './work';

interface Props {
  section: Section;
  /** The database's number for this section (from my_work_counts) */
  count: number;
  /** Rows on screen after the search; shown next to the count only when it differs */
  shown: number;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** A titled, collapsible block of the inbox with its count. */
export function WorkSection({ section, count, shown, collapsed, onToggle, children }: Props) {
  const { t } = useI18n();
  const id = `work-${section}`;
  const tone = section === 'returned' ? 'bg-amber-100 text-amber-900' : section === 'drafts' ? 'bg-ink-100 text-ink-700' : 'bg-brand-100 text-brand-900';
  return (
    <section id={id} aria-labelledby={`${id}-title`} data-section={section} className="scroll-mt-20">
      <Card className="overflow-hidden">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-controls={`${id}-body`}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-start transition-colors hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
        >
          <ChevronDown className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${collapsed ? 'ltr:-rotate-90 rtl:rotate-90' : ''}`} />
          <h2 id={`${id}-title`} className="text-base font-semibold text-ink-900">
            {t(SECTION_TITLE[section])}
          </h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${tone}`} data-count={count}>
            {shown !== count ? t('work.shownOf', { shown, count }) : count}
          </span>
        </button>
        {!collapsed && (
          <div id={`${id}-body`} className="border-t border-ink-100">
            {children}
          </div>
        )}
      </Card>
    </section>
  );
}
