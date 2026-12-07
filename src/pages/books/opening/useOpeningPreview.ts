import { useEffect, useState } from 'react';
import { useI18n } from '../../../i18n/I18nProvider';
import { supabase } from '../../../lib/supabase';
import { dbErrorText } from '../books';

export interface PreviewTotals {
  cash: string;
  funds: string;
  capital: string;
  equity: string;
}

export interface PreviewLine {
  error: string | null;
  base: string | null;
}

export type OpeningPreview =
  | { status: 'idle' }
  | { status: 'loading'; lines: Map<number, PreviewLine> | null; totals: PreviewTotals | null }
  | { status: 'ready'; key: string; lines: Map<number, PreviewLine>; totals: PreviewTotals }
  | { status: 'error'; message: string };

const PREVIEW_COLUMNS = 'sort_no, section, line_no, label, error, base_amount:base_amount::text';

interface Row {
  section: string;
  line_no: number | null;
  label: string;
  error: string | null;
  base_amount: string | null;
}

const ZERO = '0';

function read(rows: Row[]): { lines: Map<number, PreviewLine>; totals: PreviewTotals } {
  const lines = new Map<number, PreviewLine>();
  const totals: PreviewTotals = { cash: ZERO, funds: ZERO, capital: ZERO, equity: ZERO };
  for (const r of rows) {
    if (r.section === 'line' && r.line_no !== null) lines.set(r.line_no, { error: r.error, base: r.base_amount });
    else if (r.section === 'summary') {
      const value = r.base_amount ?? ZERO;
      if (r.label === 'cash_total') totals.cash = value;
      else if (r.label === 'funds_total') totals.funds = value;
      else if (r.label === 'capital_total') totals.capital = value;
      else if (r.label === 'equity') totals.equity = value;
    }
  }
  return { lines, totals };
}

/**
 * About one second after the last change, asks the database to check the lines and total them. Each change cancels
 * the pending call and drops any answer to older lines, so typing is never blocked.
 */
export function useOpeningPreview(companyId: string, lines: Record<string, unknown>[]): OpeningPreview {
  const { t } = useI18n();
  const [state, setState] = useState<OpeningPreview>({ status: 'idle' });
  const key = lines.length ? JSON.stringify(lines) : '';

  useEffect(() => {
    if (!key) {
      setState({ status: 'idle' });
      return;
    }
    let cancelled = false;
    setState((prev) => ({ status: 'loading', lines: prev.status === 'ready' || prev.status === 'loading' ? prev.lines : null, totals: prev.status === 'ready' || prev.status === 'loading' ? prev.totals : null }));
    const timer = window.setTimeout(async () => {
      const { data, error } = await supabase
        .rpc('preview_opening_balances', { p_company: companyId, p_lines: JSON.parse(key) as unknown })
        .select(PREVIEW_COLUMNS);
      if (cancelled) return;
      if (error || !Array.isArray(data)) return setState({ status: 'error', message: dbErrorText(error, t) });
      setState({ status: 'ready', key, ...read(data as unknown as Row[]) });
    }, 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [companyId, key, t]);

  // An answer that belongs to older lines is only good for the totals shown while the new ones are checked.
  if (state.status === 'ready' && state.key !== key) return { status: 'loading', lines: null, totals: state.totals };
  return state;
}
