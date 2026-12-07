import { ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import { Alert, Card } from '../../../components/ui/Feedback';
import { SelectInput, TextArea, TextInput } from '../../../components/ui/Field';
import type { TranslationKey } from '../../../i18n/en';
import { useI18n } from '../../../i18n/I18nProvider';
import { foldText, matchesQuery } from '../../../lib/search';
import { supabase } from '../../../lib/supabase';
import { CURRENCIES, type Currency } from '../../../types';
import { dbErrorText, type BooksAccess } from '../books';
import { money } from '../transfers/transfers';
import {
  applyPaste,
  blankRow,
  buildLines,
  cleanNumber,
  initialDraft,
  metaFor,
  OPENING_KINDS,
  rowCurrency,
  rowIsFilled,
  rowNeedsNegativeTick,
  SECTION_TITLE,
  type Choice,
  type OpeningDraft,
  type OpeningKind,
  type OpeningRow,
  type OpeningSheet,
  type Sources,
} from './opening';
import { OpeningTotals } from './OpeningTotals';
import { PasteDialog } from './PasteDialog';
import { useOpeningPreview, type PreviewLine } from './useOpeningPreview';
import { notifyWorkDone } from '../../work/workSignal';

interface Props {
  access: BooksAccess;
  sources: Sources;
  /** The sheet being changed; null starts a new one. */
  sheet: OpeningSheet | null;
  /** A reversed sheet whose figures a new sheet starts from. */
  seed: OpeningSheet | null;
  onCancel: () => void;
  onSaved: (message: string) => void;
  /** The sheet was saved but a later step was refused: reload it and stay here. */
  onChanged: () => void;
}

const HINT: Record<OpeningKind, TranslationKey> = {
  account: 'opening.hint.account',
  project: 'opening.hint.project',
  partner: 'opening.hint.partner',
  vendor: 'opening.hint.vendor',
};

const ENTITY_LABEL: Record<OpeningKind, TranslationKey> = {
  account: 'opening.field.account',
  project: 'opening.field.project',
  partner: 'opening.field.partner',
  vendor: 'opening.field.vendor',
};

const CHOOSE: Record<OpeningKind, TranslationKey> = {
  account: 'opening.choose.account',
  project: 'opening.choose.project',
  partner: 'opening.choose.partner',
  vendor: 'opening.choose.vendor',
};

const AMOUNT_LABEL: Record<OpeningKind, TranslationKey> = {
  account: 'opening.field.balance',
  project: 'opening.field.funds',
  partner: 'opening.field.capital',
  vendor: 'opening.field.charge',
};

const SEARCH_AFTER = 6;

export function OpeningEditor({ access, sources, sheet, seed, onCancel, onSaved, onChanged }: Props) {
  const { t } = useI18n();
  const base = sources.baseCurrency;
  const [draft, setDraft] = useState<OpeningDraft>(() => initialDraft(sources, sheet ?? seed));
  const [entryId, setEntryId] = useState<string | null>(sheet?.entry_id ?? null);
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pasteKind, setPasteKind] = useState<OpeningKind | null>(null);

  const meta = useMemo(() => metaFor(sources), [sources]);
  const built = useMemo(() => buildLines(draft, meta), [draft, meta]);
  const preview = useOpeningPreview(access.companyId, built.lines);

  const results = useMemo(() => {
    const map = new Map<string, PreviewLine>();
    if (preview.status !== 'ready') return map;
    built.keys.forEach((key, index) => {
      const line = preview.lines.get(index + 1);
      if (line) map.set(key, line);
    });
    return map;
  }, [preview, built.keys]);

  const totals = preview.status === 'ready' || preview.status === 'loading' ? preview.totals : null;

  const change = (kind: OpeningKind, key: string, patch: Partial<OpeningRow>) =>
    setDraft((d) => ({ ...d, [kind]: d[kind].map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const remove = (kind: OpeningKind, key: string) => setDraft((d) => ({ ...d, [kind]: d[kind].filter((r) => r.key !== key) }));
  const add = (kind: OpeningKind) => setDraft((d) => ({ ...d, [kind]: [...d[kind], blankRow('', kind === 'account' ? '' : base)] }));

  function paste(kind: OpeningKind, text: string) {
    const outcome = applyPaste(kind, draft[kind], sources, text);
    setDraft((d) => ({ ...d, [kind]: outcome.rows }));
    return { added: outcome.added, problems: outcome.problems };
  }

  async function save(next: 'draft' | 'submit') {
    setBusy(next);
    setError(null);
    const { data, error: saveError } = await supabase.rpc('save_opening_balances', {
      p_company: access.companyId,
      p_entry: entryId,
      p_date: draft.date || null,
      p_lines: built.lines,
      p_notes: draft.notes,
    });
    if (saveError || typeof data !== 'string') {
      setBusy(null);
      return setError(dbErrorText(saveError, t));
    }
    setEntryId(data);
    if (next === 'draft') {
      setBusy(null);
      notifyWorkDone(null);
      return onSaved(t('payments.savedDraft'));
    }
    const { error: submitError } = await supabase.rpc('submit_entry', { p_entry: data });
    setBusy(null);
    if (submitError) {
      onChanged();
      notifyWorkDone(null);
      return setError(t('payments.nextRefused', { message: dbErrorText(submitError, t) }));
    }
    onSaved(t('opening.done.submitted'));
    notifyWorkDone(t('opening.done.submitted'));
  }

  const flow = access.selfService ? t('opening.flow.self') : t('opening.flow.managed');

  return (
    <div className="animate-fade-in space-y-5">
      <p className="max-w-3xl text-sm leading-relaxed text-ink-600">{flow}</p>

      <Card className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium text-ink-800">{t('opening.field.date')}</span>
          <TextInput type="date" dir="ltr" value={draft.date} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))} />
          <span className="block text-xs text-ink-500">{t('opening.field.dateHint')}</span>
        </label>
        <label className="block space-y-1.5">
          <span className="flex items-baseline justify-between gap-2 text-sm font-medium text-ink-800">
            <span>{t('opening.field.notes')}</span>
            <span className="text-xs font-normal text-ink-400">{t('common.optional')}</span>
          </span>
          <TextArea rows={2} dir="auto" value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
        </label>
      </Card>

      {OPENING_KINDS.map((kind) => (
        <SheetSection
          key={kind}
          kind={kind}
          rows={draft[kind]}
          choices={sources.entities[kind]}
          base={base}
          meta={meta}
          results={results}
          onChange={(key, patch) => change(kind, key, patch)}
          onRemove={(key) => remove(kind, key)}
          onAdd={() => add(kind)}
          onPaste={() => setPasteKind(kind)}
        />
      ))}

      {preview.status === 'idle' && <p className="rounded-lg bg-ink-50 px-4 py-3 text-sm text-ink-600">{t('opening.previewIdle')}</p>}
      {preview.status === 'error' && <Alert tone="error"><p dir="auto">{preview.message}</p></Alert>}
      {totals && <OpeningTotals totals={totals} currency={base} updating={preview.status === 'loading'} />}

      {error && (
        <Alert tone="error">
          <p dir="auto" className="whitespace-pre-line">{error}</p>
        </Alert>
      )}

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <p className="px-1 text-sm text-ink-600">
          {totals ? (
            <>
              {t('opening.total.equityShort')}: <span dir="ltr" className={`font-semibold tabular-nums ${totals.equity.startsWith('-') ? 'text-red-700' : 'text-ink-900'}`}>{money(totals.equity, base)}</span>
            </>
          ) : (
            t('opening.linesCount', { count: built.lines.length })
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" className="!px-3 sm:!px-4" disabled={!!busy} onClick={onCancel}>{t('common.cancel')}</Button>
          <Button variant="secondary" className="!px-3 sm:!px-4" loading={busy === 'draft'} disabled={!!busy} onClick={() => void save('draft')}>{t('payments.saveDraft')}</Button>
          {!access.selfService && (
            <Button className="!px-3 sm:!px-4" loading={busy === 'submit'} disabled={!!busy} onClick={() => void save('submit')}>{t('payments.saveSubmit')}</Button>
          )}
        </div>
      </div>

      {pasteKind && <PasteDialog key={pasteKind} kind={pasteKind} onApply={paste} onClose={() => setPasteKind(null)} />}
    </div>
  );
}

interface SectionProps {
  kind: OpeningKind;
  rows: OpeningRow[];
  choices: Choice[];
  base: Currency;
  meta: ReturnType<typeof metaFor>;
  results: Map<string, PreviewLine>;
  onChange: (key: string, patch: Partial<OpeningRow>) => void;
  onRemove: (key: string) => void;
  onAdd: () => void;
  onPaste: () => void;
}

function SheetSection({ kind, rows, choices, base, meta, results, onChange, onRemove, onAdd, onPaste }: SectionProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const byId = useMemo(() => new Map(choices.map((c) => [c.id, c])), [choices]);
  const filled = rows.filter((r) => rowIsFilled(kind, r)).length;
  const visible = rows.filter((r) => {
    const c = byId.get(r.entityId);
    return matchesQuery(query, [c?.code, c?.name, c?.engineer, r.amount, r.office]);
  });

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-100 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink-900">{t(SECTION_TITLE[kind])}</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-500">{t(HINT[kind])}</p>
          <p className="mt-1 text-xs font-medium text-ink-500">{t('opening.filledCount', { filled, total: rows.length })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={<ClipboardPaste className="h-4 w-4" />} onClick={onPaste}>{t('opening.paste.button')}</Button>
          <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={onAdd}>{t('opening.addRow')}</Button>
        </div>
      </div>
      {rows.length > SEARCH_AFTER && (
        <div className="border-b border-ink-100 px-5 py-3 sm:px-6">
          <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('opening.search')} aria-label={t('opening.search')} className="sm:max-w-xs" />
        </div>
      )}
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-500 sm:px-6">{t('opening.noRows')}</p>
      ) : visible.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-500 sm:px-6">{t('books.noMatch')}</p>
      ) : (
        <ul className="space-y-3 px-5 py-5 sm:px-6">
          {visible.map((row) => (
            <RowEditor
              key={row.key}
              kind={kind}
              row={row}
              choices={choices}
              taken={kind === 'account' || kind === 'partner' ? new Set(rows.filter((r) => r.key !== row.key).map((r) => r.entityId)) : null}
              base={base}
              meta={meta}
              result={results.get(row.key) ?? null}
              onChange={(patch) => onChange(row.key, patch)}
              onRemove={() => onRemove(row.key)}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function choiceLabel(kind: OpeningKind, c: Choice, off: string): string {
  // A custody account is shown with its engineer's name unless the account's own name already says it.
  const withEngineer = c.engineer && !foldText(c.name).includes(foldText(c.engineer)) ? ` · ${c.engineer}` : '';
  const text = kind === 'account'
    ? `${c.name}${withEngineer}${c.currency ? ` (${c.currency})` : ''}`
    : kind === 'partner'
      ? c.name
      : `${c.code} · ${c.name}`;
  return c.inactive ? `${text} (${off})` : text;
}

interface RowProps {
  kind: OpeningKind;
  row: OpeningRow;
  choices: Choice[];
  taken: Set<string> | null;
  base: Currency;
  meta: ReturnType<typeof metaFor>;
  result: PreviewLine | null;
  onChange: (patch: Partial<OpeningRow>) => void;
  onRemove: () => void;
}

function RowEditor({ kind, row, choices, taken, base, meta, result, onChange, onRemove }: RowProps) {
  const { t } = useI18n();
  const options = taken ? choices.filter((c) => !taken.has(c.id)) : choices;
  const currency = rowCurrency(kind, row, meta);
  const foreign = (kind === 'account' || kind === 'project') && currency !== base;
  const tick = rowNeedsNegativeTick(kind, row, meta);
  const amountLabel = t(AMOUNT_LABEL[kind]) + (kind === 'account' || kind === 'partner' ? ` (${currency})` : '');
  const tidy = (field: 'amount' | 'office' | 'rate') => () => {
    const cleaned = cleanNumber(row[field]);
    if (cleaned !== row[field]) onChange({ [field]: cleaned });
  };

  return (
    <li className="rounded-lg border border-ink-200 bg-white p-3">
      <div className="flex flex-wrap items-end gap-3">
        <Cell label={t(ENTITY_LABEL[kind])} className="min-w-[13rem] flex-[3]">
          <SelectInput
            value={row.entityId}
            onChange={(e) => {
              const picked = choices.find((c) => c.id === e.target.value);
              onChange({ entityId: e.target.value, ...(kind === 'account' && picked?.currency ? { currency: picked.currency } : {}) });
            }}
          >
            <option value="">{t(CHOOSE[kind])}</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>{choiceLabel(kind, c, t('opening.switchedOff'))}</option>
            ))}
          </SelectInput>
        </Cell>

        {(kind === 'project' || kind === 'vendor') && (
          <Cell label={t('payments.field.currency')} className="w-28">
            <SelectInput value={row.currency || base} onChange={(e) => onChange({ currency: e.target.value as Currency })}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </SelectInput>
          </Cell>
        )}

        <Cell label={amountLabel} className="min-w-[8rem] flex-1">
          <TextInput inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0.00" value={row.amount} onChange={(e) => onChange({ amount: e.target.value })} onBlur={tidy('amount')} className="tabular-nums" />
        </Cell>

        {kind === 'vendor' && (
          <Cell label={t('opening.field.pay')} className="min-w-[8rem] flex-1">
            <TextInput inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0.00" value={row.office} onChange={(e) => onChange({ office: e.target.value })} onBlur={tidy('office')} className="tabular-nums" />
          </Cell>
        )}

        {foreign && (
          <Cell label={t('payments.field.rate')} className="min-w-[8rem] flex-1">
            <TextInput inputMode="decimal" dir="ltr" autoComplete="off" placeholder={`1 ${currency} = ? ${base}`} value={row.rate} onChange={(e) => onChange({ rate: e.target.value })} onBlur={tidy('rate')} className="tabular-nums" />
          </Cell>
        )}

        <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={onRemove} aria-label={t('opening.removeRow')} title={t('opening.removeRow')}>
          <span className="hidden sm:inline">{t('opening.removeRow')}</span>
        </Button>
      </div>

      {tick && (
        <label className="mt-3 flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" checked={row.confirmNegative} onChange={(e) => onChange({ confirmNegative: e.target.checked })} className="h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-brand-500" />
          {t('opening.negativeOk')}
        </label>
      )}
      {result?.error && <p dir="auto" className="mt-2 text-sm font-medium text-red-700">{result.error}</p>}
      {!result?.error && foreign && result?.base && (
        <p dir="ltr" className="mt-2 text-xs tabular-nums text-ink-500 rtl:text-end">{`= ${money(result.base, base)}`}</p>
      )}
    </li>
  );
}

function Cell({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="block text-xs font-medium text-ink-600">{label}</span>
      {children}
    </label>
  );
}
