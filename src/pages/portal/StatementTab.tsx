import { ExternalLink, ReceiptText } from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Card, EmptyState } from '../../components/ui/Feedback';
import { Field, SelectInput, TextInput } from '../../components/ui/Field';
import { useI18n } from '../../i18n/I18nProvider';
import type { Currency } from '../../types';
import { Effect, Money } from './Amounts';
import { usePortalFormat } from './format';
import { loadStatement, safeLink, STATEMENT_KINDS, usePortalQuery, type PortalProject, type StatementRow } from './portal';
import { Query } from './Query';

/** What a row says besides its type: the text of an expense, the vendor of a payment, a fee instalment. */
function RowDetail({ row }: { row: StatementRow }) {
  const { t } = useI18n();
  const text = row.description.trim();
  let main: ReactNode = null;

  switch (row.kind) {
    case 'opening_balance':
      main = text === 'Opening balance' ? null : text;
      break;
    case 'payment_received':
      main = text === 'Payment received' ? null : text;
      break;
    case 'management_fee':
      if (text === 'Management fee') main = null;
      else if (text === 'Management fee instalment') main = t('portal.desc.instalment');
      else if (text === 'Management fee instalment (paid directly)') main = t('portal.desc.instalmentDirect');
      else main = text;
      break;
    case 'vendor_payment':
      main = (
        <>
          <bdi>{row.vendor ?? text}</bdi>
          {/\(refund\)$/.test(text) ? ` · ${t('portal.desc.refund')}` : ''}
        </>
      );
      break;
    default:
      main = text;
  }

  const meta = [row.category, row.item].filter((v): v is string => Boolean(v));
  return (
    <>
      {main && <p className="text-sm text-ink-700">{row.kind === 'expense' ? <bdi>{main}</bdi> : main}</p>}
      {meta.length > 0 && (
        <p className="text-xs text-ink-500">
          {meta.map((m, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              <bdi>{m}</bdi>
            </span>
          ))}
        </p>
      )}
    </>
  );
}

function Receipt({ link }: { link: string | null }) {
  const { t } = useI18n();
  const href = safeLink(link);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
    >
      <ExternalLink className="h-3 w-3 rtl:-scale-x-100" />
      {t('portal.statement.receipt')}
    </a>
  );
}

function Amount({ row, currency }: { row: StatementRow; currency: Currency }) {
  return <Money value={row.amount} currency={row.currency} withCode={row.currency !== currency} />;
}

function label(row: StatementRow, t: ReturnType<typeof useI18n>['t']): string {
  return row.kind ? t(`portal.kind.${row.kind}`) : row.description;
}

/** Every movement of his funds in this project, with the running balance the database worked out. */
export function StatementTab({ project, currency }: { project: PortalProject; currency: Currency }) {
  const load = useCallback(() => loadStatement(project.id), [project.id]);
  const { state, retry } = usePortalQuery(load);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [kind, setKind] = useState('');

  return (
    <Query state={state} retry={retry}>
      {(rows) => (
        <Body
          rows={rows}
          currency={currency}
          filters={{ from, to, kind }}
          onFrom={setFrom}
          onTo={setTo}
          onKind={setKind}
          onClear={() => {
            setFrom('');
            setTo('');
            setKind('');
          }}
        />
      )}
    </Query>
  );
}

interface BodyProps {
  rows: StatementRow[];
  currency: Currency;
  filters: { from: string; to: string; kind: string };
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  onKind: (v: string) => void;
  onClear: () => void;
}

function Body({ rows, currency, filters, onFrom, onTo, onKind, onClear }: BodyProps) {
  const { t } = useI18n();
  const format = usePortalFormat();
  const shown = useMemo(
    () => rows.filter((r) => (!filters.from || r.date >= filters.from) && (!filters.to || r.date <= filters.to) && (!filters.kind || r.kind === filters.kind)),
    [rows, filters.from, filters.to, filters.kind],
  );
  const last = rows.length > 0 ? rows[rows.length - 1] : null;
  const filtered = Boolean(filters.from || filters.to || filters.kind);

  return (
    <div className="space-y-4">
      {rows.length > 0 && (
        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <Field label={t('portal.statement.from')}>
            {(id) => <TextInput id={id} type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => onFrom(e.target.value)} />}
          </Field>
          <Field label={t('portal.statement.to')}>
            {(id) => <TextInput id={id} type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => onTo(e.target.value)} />}
          </Field>
          <div className="col-span-2 sm:col-span-1">
            <Field label={t('portal.statement.kind')}>
              {(id) => (
                <SelectInput id={id} value={filters.kind} onChange={(e) => onKind(e.target.value)}>
                  <option value="">{t('portal.statement.allKinds')}</option>
                  {STATEMENT_KINDS.map((k) => (
                    <option key={k} value={k}>{t(`portal.kind.${k}`)}</option>
                  ))}
                </SelectInput>
              )}
            </Field>
          </div>
          {filtered && (
            <div className="col-span-2 sm:col-span-1">
              <Button variant="ghost" onClick={onClear}>{t('portal.statement.clear')}</Button>
            </div>
          )}
        </div>
      )}

      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<ReceiptText className="h-6 w-6" />} title={t('portal.statement.empty')} />
        ) : shown.length === 0 ? (
          <EmptyState icon={<ReceiptText className="h-6 w-6" />} title={t('portal.statement.noMatch')}>
            <Button variant="secondary" onClick={onClear}>{t('portal.statement.clear')}</Button>
          </EmptyState>
        ) : (
          <>
            <p className="border-b border-ink-100 px-5 py-3 text-xs text-ink-500">
              {t('portal.statement.count', { shown: format.number(String(shown.length)), total: format.number(String(rows.length)) })}
            </p>

            {/* Phones: one small card per movement. */}
            <ul className="divide-y divide-ink-100 sm:hidden">
              {shown.map((r) => (
                <li key={r.rowNo} className="space-y-2.5 px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-900">{label(r, t)}</p>
                      <RowDetail row={r} />
                      <Receipt link={r.receiptLink} />
                    </div>
                    <p className="shrink-0 text-xs text-ink-500">{format.date(r.date)}</p>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                    <div>
                      <dt className="text-xs text-ink-500">{t('portal.statement.amount')}</dt>
                      <dd className="text-ink-900"><Amount row={r} currency={currency} /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-500">{t('portal.statement.effect')}</dt>
                      <dd><Effect value={r.effect} currency={currency} /></dd>
                    </div>
                    <div className="col-span-2 flex items-baseline justify-between border-t border-ink-100 pt-1.5">
                      <dt className="text-xs text-ink-500">{t('portal.statement.balance')}</dt>
                      <dd className="font-medium text-ink-900"><Money value={r.balance} currency={currency} /></dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[40rem] text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50/60 text-xs font-medium uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-2.5 text-start">{t('portal.statement.date')}</th>
                    <th className="px-3 py-2.5 text-start">{t('portal.statement.details')}</th>
                    <th className="px-3 py-2.5 text-right">{t('portal.statement.amount')}</th>
                    <th className="px-3 py-2.5 text-right">{t('portal.statement.effect')}</th>
                    <th className="px-4 py-2.5 text-right">{t('portal.statement.balance')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {shown.map((r) => (
                    <tr key={r.rowNo} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-ink-700">{format.date(r.date)}</td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-ink-900">{label(r, t)}</p>
                        <RowDetail row={r} />
                        <Receipt link={r.receiptLink} />
                      </td>
                      <td className="px-3 py-3 text-right text-ink-900"><Amount row={r} currency={currency} /></td>
                      <td className="px-3 py-3 text-right"><Effect value={r.effect} currency={currency} /></td>
                      <td className="px-4 py-3 text-right font-medium text-ink-900"><Money value={r.balance} currency={currency} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {last && (
          <div className="flex items-baseline justify-between gap-3 rounded-b-xl bg-brand-900 px-5 py-4 text-white">
            <span className="text-sm text-brand-100">{t('portal.left')}</span>
            <span className="text-xl font-semibold"><Money value={last.balance} currency={currency} withCode /></span>
          </div>
        )}
      </Card>
    </div>
  );
}
