import { createContext, useContext } from 'react';
import type { Currency } from '../../types';

export type Digits = 'latin' | 'arabic';

const ARABIC_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** Digits and the decimal and thousands marks of a number, written the Arabic-Indic way. */
export function toArabicDigits(value: string): string {
  return value.replace(/\d/g, (d) => ARABIC_INDIC[Number(d)]).replace(/\./g, '٫').replace(/,/g, '٬');
}

/** Puts a left-to-right piece (an amount with its code) inside a sentence without scrambling an Arabic line. */
export function isolate(text: string): string {
  return `\u2066${text}\u2069`;
}

export interface PortalFormat {
  /** Arabic-Indic digits are in use (Arabic language with that option chosen). */
  arabicDigits: boolean;
  digits: Digits;
  setDigits: (digits: Digits) => void;
  /** A grouped amount with its decimals, without the currency. */
  amount: (value: string, currency: Currency) => string;
  /** A plain number such as a quantity, a percentage or a count. */
  number: (value: string) => string;
  date: (value: string) => string;
  /** Keeps a left-to-right piece (an amount with its code) in one piece inside an Arabic sentence; English is left alone. */
  ltr: (text: string) => string;
}

export const FormatContext = createContext<PortalFormat | null>(null);

export function usePortalFormat(): PortalFormat {
  const ctx = useContext(FormatContext);
  if (!ctx) throw new Error('usePortalFormat must be used inside PortalFormatProvider');
  return ctx;
}
