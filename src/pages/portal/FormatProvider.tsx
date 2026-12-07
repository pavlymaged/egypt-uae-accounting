import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useI18n, type Lang } from '../../i18n/I18nProvider';
import { trimZeros } from '../../lib/decimal';
import { formatNumber } from '../../lib/money';
import { FormatContext, isolate, toArabicDigits, type Digits, type PortalFormat } from './format';

const STORAGE_KEY = 'thalatha.portal.digits';

function readDigits(): Digits {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'arabic' ? 'arabic' : 'latin';
  } catch {
    return 'latin';
  }
}

function dateText(value: string, lang: Lang, arabicDigits: boolean): string {
  if (!value) return '—';
  const [y, m, d] = value.slice(0, 10).split('-').map((p) => parseInt(p, 10));
  if (!y || !m || !d) return value;
  const locale = lang === 'ar' ? (arabicDigits ? 'ar-u-nu-arab' : 'ar-u-nu-latn') : 'en-GB';
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** The portal's number and date format: Latin digits, or Arabic-Indic digits when the client chose that. */
export function PortalFormatProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const [digits, setDigitsState] = useState<Digits>(readDigits);
  const arabicDigits = lang === 'ar' && digits === 'arabic';

  const setDigits = useCallback((next: Digits) => {
    setDigitsState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* the choice just is not remembered */
    }
  }, []);

  const value = useMemo<PortalFormat>(() => {
    const map = (text: string) => (arabicDigits ? toArabicDigits(text) : text);
    return {
      arabicDigits,
      digits,
      setDigits,
      amount: (v, currency) => map(formatNumber(v, currency)),
      number: (v) => map(trimZeros(v)),
      date: (v) => dateText(v, lang, arabicDigits),
      ltr: (text) => (lang === 'ar' ? isolate(text) : text),
    };
  }, [arabicDigits, digits, lang, setDigits]);

  return <FormatContext.Provider value={value}>{children}</FormatContext.Provider>;
}
