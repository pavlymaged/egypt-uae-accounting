import { Clock } from 'lucide-react';
import { Badge } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate } from '../../lib/dates';
import { ACTION_LABEL, formatWaited, typeLabel, waitedFor, type WorkRow, type WorkTarget } from './work';

interface Props {
  row: WorkRow;
  /** Show the company name (hidden when the inbox is already filtered to one company). */
  showCompany: boolean;
  now: number;
  target: WorkTarget | null;
  onOpen: () => void;
}

/** One item of the inbox: what it is, where, who, how long it has waited, and one button that opens it where it is handled. */
export function WorkItemRow({ row, showCompany, now, target, onOpen }: Props) {
  const { t, lang } = useI18n();
  const verb = ACTION_LABEL[row.action] ? t(ACTION_LABEL[row.action]) : t('work.action.open');
  const type = typeLabel(row, lang, t);
  const wait = waitedFor(row.since, now);
  const company = row.is_internal ? t('work.thalatha') : row.company_name;

  let whoLabel: string | null = null;
  if (row.person_name) {
    if (row.section === 'returned') whoLabel = t('work.by.returned');
    else if (row.section === 'to_post') whoLabel = row.status === 'draft' ? t('work.by.recorded') : t('work.by.submitted');
    else if (row.section === 'to_review') whoLabel = row.item_kind === 'site_claim' ? t('work.by.from') : t('work.by.submitted');
  }

  return (
    <li
      data-item-id={row.item_id}
      data-section={row.section}
      data-kind={row.item_kind}
      onClick={target ? onOpen : undefined}
      className={`transition-colors ${target ? 'cursor-pointer hover:bg-brand-50/40' : ''}`}
    >
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge tone={row.section === 'returned' ? 'warning' : 'brand'}>{type}</Badge>
            {showCompany && (
              <span className="text-xs font-medium text-ink-500">
                <bdi>{company}</bdi>
              </span>
            )}
          </div>
          <p className="break-words font-medium text-ink-900">
            <bdi>{row.title || type}</bdi>
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500">
            {row.project_code && (
              <span dir="ltr" className="font-mono text-xs text-ink-600">
                {row.project_code}
              </span>
            )}
            {row.item_date && <span className="tabular-nums">{formatDate(row.item_date, lang)}</span>}
            {whoLabel && row.person_name && (
              <span>
                {whoLabel} <bdi className="font-medium text-ink-700">{row.person_name}</bdi>
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-ink-400" />
              {wait ? t('work.waiting', { time: formatWaited(wait, lang) }) : t('work.waitingNow')}
            </span>
          </p>
          {row.section === 'returned' && row.comment && (
            <div className="rounded-lg border-s-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span className="font-semibold">{t('payments.returnComment')}: </span>
              <bdi>{row.comment}</bdi>
            </div>
          )}
        </div>
        <div className="sm:shrink-0" onClick={(e) => e.stopPropagation()}>
          {target ? (
            <Button
              variant={row.section === 'drafts' ? 'secondary' : 'primary'}
              className="w-full sm:w-auto"
              onClick={onOpen}
              aria-label={`${verb}: ${row.title || type}`}
            >
              {verb}
            </Button>
          ) : (
            <p className="max-w-[14rem] text-xs text-ink-500">{t('work.noScreen')}</p>
          )}
        </div>
      </div>
    </li>
  );
}
