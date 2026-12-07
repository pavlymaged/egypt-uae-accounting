import { useState } from 'react';
import { Field, TextArea } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import type { TranslationKey } from '../../../i18n/en';
import { useI18n } from '../../../i18n/I18nProvider';
import { SECTION_TITLE, type OpeningKind, type PasteProblem } from './opening';

interface Outcome {
  added: number;
  problems: PasteProblem[];
}

interface Props {
  kind: OpeningKind;
  /** Applies the pasted text to the sheet and says what was filled and what did not match. */
  onApply: (kind: OpeningKind, text: string) => Outcome;
  onClose: () => void;
}

const COLUMNS: Record<OpeningKind, TranslationKey> = {
  account: 'opening.paste.columns.account',
  project: 'opening.paste.columns.project',
  partner: 'opening.paste.columns.partner',
  vendor: 'opening.paste.columns.vendor',
};

const PROBLEM: Record<PasteProblem['reason'], TranslationKey> = {
  notFound: 'opening.paste.notFound',
  ambiguous: 'opening.paste.ambiguous',
  currency: 'opening.paste.badCurrency',
};

export function PasteDialog({ kind, onApply, onClose }: Props) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  function submit() {
    if (outcome) return onClose();
    const result = onApply(kind, text);
    if (result.added > 0 && result.problems.length === 0) return onClose();
    setOutcome(result);
  }

  return (
    <Modal
      open
      wide
      title={`${t('opening.paste.title')}: ${t(SECTION_TITLE[kind])}`}
      description={t('opening.paste.intro')}
      submitLabel={outcome ? t('common.close') : t('opening.paste.apply')}
      onClose={onClose}
      onSubmit={submit}
    >
      {outcome ? (
        <div className="space-y-3" role="status">
          <p className="text-sm font-medium text-ink-900">{outcome.added > 0 ? t('opening.paste.filled', { count: outcome.added }) : t('opening.paste.nothing')}</p>
          {outcome.problems.length > 0 && (
            <ul className="space-y-1.5">
              {outcome.problems.map((p, i) => (
                <li key={`${p.line}-${i}`} dir="auto" className="rounded-md bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700">
                  {t(PROBLEM[p.reason], { value: p.text || '-' })}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs leading-relaxed text-ink-600">{t(COLUMNS[kind])}</p>
          <Field label={t('opening.paste.label')} hint={t('opening.paste.numbersHint')}>
            {(id, describedBy) => (
              <TextArea id={id} aria-describedby={describedBy} dir="auto" rows={9} autoFocus value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-xs" />
            )}
          </Field>
        </>
      )}
    </Modal>
  );
}
