import type { Currency } from '../types';

const THREE_DECIMAL: Currency[] = ['BHD', 'OMR'];

export function currencyDecimals(currency: Currency): number {
  return THREE_DECIMAL.includes(currency) ? 3 : 2;
}

export function isValidAmount(value: string, currency: Currency): boolean {
  const decimals = currencyDecimals(currency);
  return new RegExp(`^\\d{1,13}(\\.\\d{1,${decimals}})?$`).test(value.trim());
}

const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

// Accepts Arabic-Indic digits and separators, so amounts typed on an Arabic keyboard still read as numbers.
export function numberText(value: string): string {
  return value
    .replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/\u066B/g, '.')
    .replace(/[,\u066C\s]/g, '');
}

export function normalizeAmount(value: string): string {
  return value.trim().replace(/,/g, '');
}

// An amount read back from the database for editing. The database keeps three decimals for every currency ("90.000"),
// but a two-decimal currency accepts two: drop only the extra zeros. Extra digits that are not zeros stay, so nothing is hidden
// and the usual check still tells the person.
export function editableAmount(value: string | null | undefined, currency: Currency): string {
  const raw = (value ?? '').trim();
  if (!raw.includes('.')) return raw;
  const [intPart, frac] = raw.split('.');
  const decimals = currencyDecimals(currency);
  return /^0*$/.test(frac.slice(decimals)) ? `${intPart}.${frac.slice(0, decimals)}` : raw;
}

// Groups the digits by text only. Extra stored digits are kept when they are not zeros, so nothing is hidden.
export function formatNumber(value: string | null | undefined, currency: Currency): string {
  const decimals = currencyDecimals(currency);
  const raw = (value ?? '0').trim() || '0';
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPartRaw, fracRaw = ''] = unsigned.split('.');
  const intPart = (intPartRaw.replace(/^0+(?=\d)/, '') || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const kept = fracRaw.length > decimals ? fracRaw.slice(0, decimals) + fracRaw.slice(decimals).replace(/0+$/, '') : fracRaw;
  const frac = kept.padEnd(decimals, '0');
  return `${negative ? '-' : ''}${intPart}${frac ? `.${frac}` : ''}`;
}

export function formatAmount(value: string | null | undefined, currency: Currency): string {
  return `${currency} ${formatNumber(value, currency)}`;
}
