import type { Currency } from '../../types';
import { usePortalFormat } from './format';
import { isNegative, isZero } from './portal';

/** An amount, always laid out left to right so signs and the currency code stay in place in Arabic too. */
export function Money({ value, currency, withCode = false, className = '' }: { value: string; currency: Currency; withCode?: boolean; className?: string }) {
  const format = usePortalFormat();
  return (
    <span dir="ltr" className={`inline-block tabular-nums ${className}`}>
      {withCode ? `${currency} ` : ''}
      {format.amount(value, currency)}
    </span>
  );
}

/** What a movement does to his funds: green with + for money in, red with - for money out, nothing for zero. */
export function Effect({ value, currency }: { value: string; currency: Currency }) {
  const format = usePortalFormat();
  if (isZero(value)) return null;
  const negative = isNegative(value);
  return (
    <span dir="ltr" className={`inline-block font-medium tabular-nums ${negative ? 'text-red-700' : 'text-emerald-700'}`}>
      {negative ? '' : '+'}
      {format.amount(value, currency)}
    </span>
  );
}
