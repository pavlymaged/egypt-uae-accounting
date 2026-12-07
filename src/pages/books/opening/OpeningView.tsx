import { Play, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Badge, Card } from '../../../components/ui/Feedback';
import { Modal } from '../../../components/ui/Modal';
import type { TranslationKey } from '../../../i18n/en';
import { useI18n } from '../../../i18n/I18nProvider';
import { formatDate, formatDateTime } from '../../../lib/dates';
import { trimZeros } from '../../../lib/decimal';
import { formatNumber } from '../../../lib/money';
import { supabase } from '../../../lib/supabase';
import type { Currency } from '../../../types';
import { notifyWorkDone } from '../../work/workSignal';
import { dbErrorText, type BooksAccess, type CashAccount } from '../books';
import { EntryActions, EntryStatusBadge } from '../entries/EntryActions';
import { EntryJournalSection, EntryTimeline, useEntryTrail } from '../entries/EntryTrail';
import { isNegativeText } from '../transfers/transfers';
import { OPENING_KINDS, SECTION_TITLE, type OpeningKind, type OpeningLine, type OpeningSheet } from './opening';
import { OpeningTotals } from './OpeningTotals';

interface Props {
  sheet: OpeningSheet;
  access: BooksAccess;
  accounts: CashAccount[];
  onEdit: () => void;
  onDone: (message: string) => void;
  onError: (message: string) => void;
  onStartAgain: () => void;
}

export function OpeningView({ sheet: s, access, accounts, onEdit, onDone, onError, onStartAgain }: Props) {
  const { t, lang } = useI18n();
  const trail = useEntryTrail(s, access.companyId);
  const [confirming, setConfirming] = useState(false);
  const base = access.currency;
  // The Post button follows `can_post_now`, which is true only after the owner confirmed.
  const flags = { ...s, can_post: s.can_post_now };
  const open = s.status === 'draft' || s.status === 'submitted' || s.status === 'rejected';

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <EntryStatusBadge status={s.status} />
          </div>
          <h2 className="text-2xl font-semibold text-ink-900">{t('opening.cutover', { date: formatDate(s.entry_date, lang) })}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {s.can_confirm && (
            <Button icon={<ShieldCheck className="h-4 w-4" />} onClick={() => setConfirming(true)}>{t('opening.confirm.button')}</Button>
          )}
          <EntryActions entry={flags} kind="opening" onEdit={onEdit} onDone={onDone} onError={onError} />
          {s.status === 'reversed' && access.canRecord && (
            <Button icon={<Play className="h-4 w-4" />} onClick={onStartAgain}>{t('opening.startAgain')}</Button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {s.status === 'posted' && <Alert tone="success"><p className="font-medium">{t('opening.banner.started', { date: formatDate(s.entry_date, lang) })}</p></Alert>}
        {s.status === 'reversed' && (
          <Alert tone="warning">
            <p className="font-medium">{t('opening.banner.reversed', { date: formatDateTime(s.reversed_at, lang) })}</p>
            {s.reversal_reason && <p dir="auto">{s.reversal_reason}</p>}
          </Alert>
        )}
        {s.status === 'rejected' && s.reject_comment && <Alert tone="warning"><p dir="auto">{t('opening.returnedWith', { comment: s.reject_comment })}</p></Alert>}
        {s.status !== 'reversed' &&
          (s.owner_confirmed ? (
            <Alert tone="info"><p>{t('opening.banner.confirmed', { date: formatDateTime(s.owner_confirmed_at, lang) })}</p></Alert>
          ) : (
            open && (
              <Alert tone="warning">
                <p className="font-medium">{t('opening.banner.waiting')}</p>
                {!access.selfService && s.status === 'draft' && <p>{t('opening.banner.submitFirst')}</p>}
              </Alert>
            )
          ))}
        {s.notes && (
          <p dir="auto" className="whitespace-pre-line rounded-lg bg-white px-4 py-3 text-sm text-ink-700 ring-1 ring-ink-200">{s.notes}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <OpeningTotals totals={{ cash: s.cash_total, funds: s.funds_total, capital: s.capital_total, equity: s.equity }} currency={base} />
          {OPENING_KINDS.map((kind) => (
            <LinesTable key={kind} kind={kind} lines={s.lines.filter((l) => l.kind === kind)} base={base} />
          ))}
        </div>
        <div>
          <EntryTimeline entry={s} trail={trail} />
        </div>
      </div>

      {(s.status === 'posted' || s.status === 'reversed') && <EntryJournalSection trail={trail} access={access} accounts={accounts} />}

      {confirming && (
        <OwnerConfirmDialog
          entryId={s.entry_id}
          onClose={() => setConfirming(false)}
          onDone={(message) => {
            setConfirming(false);
            onDone(message);
          }}
        />
      )}
    </div>
  );
}

function OwnerConfirmDialog({ entryId, onClose, onDone }: { entryId: string; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useI18n();
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!ticked) return setError(t('opening.confirm.mustTick'));
    setBusy(true);
    setError(null);
    const { error: failure } = await supabase.rpc('confirm_opening_balances', { p_entry: entryId });
    setBusy(false);
    if (failure) return setError(dbErrorText(failure, t));
    onDone(t('opening.done.confirmed'));
    notifyWorkDone(t('opening.done.confirmed'));
  }

  return (
    <Modal open title={t('opening.confirm.title')} description={t('opening.confirm.intro')} submitLabel={t('opening.confirm.submit')} busy={busy} onClose={onClose} onSubmit={() => void submit()}>
      <label className="flex items-start gap-3 text-sm text-ink-800">
        <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-ink-300 text-brand-700 focus:ring-brand-500" />
        <span>{t('opening.confirm.check')}</span>
      </label>
      {error && <p role="alert" dir="auto" className="text-sm font-medium text-red-700">{error}</p>}
    </Modal>
  );
}

interface Col {
  key: TranslationKey;
  text: (line: OpeningLine) => string;
}

const FIRST_COLUMN: Record<OpeningKind, TranslationKey> = {
  account: 'opening.field.account',
  project: 'opening.field.project',
  partner: 'opening.field.partner',
  vendor: 'opening.field.vendor',
};

function columnsFor(kind: OpeningKind, base: Currency): Col[] {
  const number = (value: string | null, currency: Currency) => (value === null ? '-' : formatNumber(value, currency));
  const currency: Col = { key: 'payments.field.currency', text: (l) => l.currency };
  const rate: Col = { key: 'payments.field.rate', text: (l) => (l.currency === base || !l.rate ? '-' : trimZeros(l.rate)) };
  const inBase: Col = { key: 'opening.col.base', text: (l) => number(l.base_amount, base) };
  const amount = (key: TranslationKey): Col => ({ key, text: (l) => number(l.amount, l.currency) });
  switch (kind) {
    case 'account':
      return [currency, amount('opening.field.balance'), rate, inBase];
    case 'project':
      return [currency, amount('opening.field.funds'), rate, inBase];
    case 'partner':
      return [amount('opening.field.capital')];
    case 'vendor':
      return [currency, amount('opening.field.charge'), { key: 'opening.field.pay', text: (l) => number(l.office_amount, l.currency) }];
  }
}

function LinesTable({ kind, lines, base }: { kind: OpeningKind; lines: OpeningLine[]; base: Currency }) {
  const { t } = useI18n();
  if (lines.length === 0) return null;
  const cols = columnsFor(kind, base);
  const heading = (c: Col) => (c.key === 'opening.col.base' ? t(c.key, { currency: base }) : t(c.key));
  const label = (l: OpeningLine) => (
    <>
      <bdi>{l.label}</bdi>
      {l.confirm_negative && isNegativeText(l.amount) && <span className="ms-2"><Badge tone="warning">{t('opening.negativeBadge')}</Badge></span>}
    </>
  );
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3 border-b border-ink-200 px-5 py-4">
        <h3 className="text-sm font-semibold text-ink-900">{t(SECTION_TITLE[kind])}</h3>
        <span className="text-xs text-ink-500">{t('opening.linesCount', { count: lines.length })}</span>
      </div>

      {/* Phones: one small card per line, so nothing has to be scrolled sideways. */}
      <ul className="divide-y divide-ink-100 sm:hidden">
        {lines.map((l) => (
          <li key={l.line_no} className="space-y-2 px-4 py-3">
            <p className="text-sm font-medium text-ink-900">{label(l)}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {cols.map((c) => (
                <div key={c.key}>
                  <dt className="text-xs text-ink-500">{heading(c)}</dt>
                  <dd className="tabular-nums text-ink-900"><span dir="ltr" className="inline-block">{c.text(l)}</span></dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      {/* Larger screens: a table. Numbers and their headings are aligned to the right in both languages. */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[30rem] text-sm">
          <thead>
            <tr className="border-b border-ink-200 bg-ink-50/60 text-xs font-medium uppercase tracking-wide text-ink-500">
              <th className="px-3 py-2.5 text-start">{t(FIRST_COLUMN[kind])}</th>
              {cols.map((c) => (
                <th key={c.key} className="px-3 py-2.5 text-right">{heading(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {lines.map((l) => (
              <tr key={l.line_no}>
                <td className={`px-3 py-2.5 font-medium text-ink-900 ${kind === 'vendor' ? 'whitespace-nowrap' : ''}`}>{label(l)}</td>
                {cols.map((c) => (
                  <td key={c.key} dir="ltr" className="px-3 py-2.5 text-right tabular-nums text-ink-900">{c.text(l)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
