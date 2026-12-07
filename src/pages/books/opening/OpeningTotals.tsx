import { Loader2 } from 'lucide-react';
import { Card } from '../../../components/ui/Feedback';
import { useI18n } from '../../../i18n/I18nProvider';
import type { Currency } from '../../../types';
import { isNegativeText, money } from '../transfers/transfers';

export interface Totals {
  cash: string;
  funds: string;
  capital: string;
  equity: string;
}

/** The three totals and the equity that balances them. The database works all of these out. */
export function OpeningTotals({ totals, currency, updating = false }: { totals: Totals; currency: Currency; updating?: boolean }) {
  const { t } = useI18n();
  const negative = isNegativeText(totals.equity);
  const figures: { label: string; value: string }[] = [
    { label: t('opening.total.cash'), value: totals.cash },
    { label: t('opening.total.funds'), value: totals.funds },
    { label: t('opening.total.capital'), value: totals.capital },
  ];
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink-900">{t('opening.summary')}</h3>
        {updating && (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-500" role="status">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t('opening.updating')}
          </span>
        )}
      </div>
      <dl className="grid gap-4 sm:grid-cols-3">
        {figures.map((f) => (
          <div key={f.label} className="space-y-1">
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">{f.label}</dt>
            <dd dir="ltr" className="text-lg font-semibold tabular-nums text-ink-900 rtl:text-end">{money(f.value, currency)}</dd>
          </div>
        ))}
      </dl>
      <div className={`mt-5 rounded-lg border px-4 py-3 ${negative ? 'border-red-200 bg-red-50' : 'border-brand-200 bg-brand-50/60'}`}>
        <p className={`text-xs font-medium uppercase tracking-wide ${negative ? 'text-red-800' : 'text-brand-800'}`}>{t('opening.total.equity')}</p>
        <p dir="ltr" className={`mt-1 text-xl font-semibold tabular-nums rtl:text-end ${negative ? 'text-red-700' : 'text-ink-900'}`}>{money(totals.equity, currency)}</p>
        {negative && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{t('opening.negativeEquity')}</p>}
      </div>
    </Card>
  );
}
