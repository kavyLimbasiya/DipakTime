import { CurrencyCode } from '../types';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; locale: string; name: string }
> = {
  INR: { symbol: '₹', locale: 'en-IN', name: 'Indian Rupee (INR ₹)' },
  USD: { symbol: '$', locale: 'en-US', name: 'US Dollar (USD $)' },
  EUR: { symbol: '€', locale: 'de-DE', name: 'Euro (EUR €)' },
  GBP: { symbol: '£', locale: 'en-GB', name: 'British Pound (GBP £)' },
};

const MAX_SAFE_PAISE = 99_999_999_999; // ₹99.99 crore per line/entry
const MAX_SAFE_MILLI_QTY = 1_000_000_000; // 1,000,000 units max

/**
 * Decimal-safe parser: converts user text like "1234.56" directly to integer
 * paise (minor units) via string splitting, avoiding IEEE-754 drift.
 */
export function toPaise(input: string | number): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    const rounded = Math.round(input * 100);
    return Math.max(-MAX_SAFE_PAISE, Math.min(MAX_SAFE_PAISE, rounded));
  }
  const cleaned = String(input ?? '').replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const negative = cleaned.startsWith('-');
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  if (!/^\d*(\.\d*)?$/.test(unsigned)) return 0;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const padded = (fracPart + '000').slice(0, 3);
  const thirdDigit = Number(padded[2]);
  let paise = Number(intPart || '0') * 100 + Number(padded.slice(0, 2));
  if (thirdDigit >= 5) paise += 1;
  if (!Number.isFinite(paise) || paise > MAX_SAFE_PAISE) {
    paise = MAX_SAFE_PAISE;
  }
  return negative ? -paise : paise;
}

/**
 * Parse a decimal quantity into scaled thousandths (milli-units) so quantities
 * like 1.25 or 0.500 multiply cleanly without float drift.
 */
export function toMilliQty(input: string | number): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    const rounded = Math.round(input * 1000);
    return Math.max(0, Math.min(MAX_SAFE_MILLI_QTY, rounded));
  }
  const cleaned = String(input ?? '').replace(/,/g, '').trim();
  if (!cleaned) return 0;
  if (!/^\d*(\.\d*)?$/.test(cleaned)) return 0;
  const [intPart = '0', fracPart = ''] = cleaned.split('.');
  const padded = (fracPart + '0000').slice(0, 4);
  let milli = Number(intPart || '0') * 1000 + Number(padded.slice(0, 3));
  if (Number(padded[3]) >= 5) milli += 1;
  if (!Number.isFinite(milli) || milli > MAX_SAFE_MILLI_QTY) {
    milli = MAX_SAFE_MILLI_QTY;
  }
  return milli;
}

/** Half-up integer division for positive/negative numerators */
export function divRoundHalfUp(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  const sign = numerator < 0 ? -1 : 1;
  const absNum = Math.abs(numerator);
  const q = Math.floor(absNum / denominator);
  const r = absNum % denominator;
  return sign * (r * 2 >= denominator ? q + 1 : q);
}

/** Convert integer paise back to exact decimal number for charts/CSV */
export function paiseToRupees(paise: number): number {
  return paise / 100;
}

/** Split paise into rupees integer and 2-digit paise string */
export function splitRupeesPaise(paise: number): {
  rupees: string;
  paise: string;
  negative: boolean;
} {
  const negative = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const r = Math.floor(abs / 100);
  const p = abs % 100;
  return {
    rupees: r.toLocaleString('en-IN'),
    paise: String(p).padStart(2, '0'),
    negative,
  };
}

export function formatMoney(
  paise: number,
  currency: CurrencyCode = 'INR',
  showDecimals = true
): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const negative = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const value = abs / 100;
  const formatted = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(value);
  return `${negative ? '-' : ''}${meta.symbol}${formatted}`;
}

export function formatPlainDecimal(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const r = Math.floor(abs / 100);
  const p = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${r}.${p}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h && rest) return `${ONES[h]} Hundred ${twoDigitsToWords(rest)}`;
  if (h) return `${ONES[h]} Hundred`;
  return twoDigitsToWords(rest);
}

/** Indian numbering system words (Crore, Lakh, Thousand, Hundred, Paise) */
export function amountInWords(
  paise: number,
  currency: CurrencyCode = 'INR'
): string {
  const abs = Math.abs(Math.round(paise));
  const major = Math.floor(abs / 100);
  const minor = abs % 100;

  const majorLabel =
    currency === 'INR'
      ? 'Rupees'
      : currency === 'USD'
        ? 'Dollars'
        : currency === 'EUR'
          ? 'Euros'
          : 'Pounds';
  const minorLabel =
    currency === 'INR'
      ? 'Paise'
      : currency === 'GBP'
        ? 'Pence'
        : 'Cents';

  if (major === 0 && minor === 0) return `Zero ${majorLabel} Only`;

  const parts: string[] = [];
  if (major > 0) {
    if (currency === 'INR') {
      const crore = Math.floor(major / 10000000);
      const lakh = Math.floor((major % 10000000) / 100000);
      const thousand = Math.floor((major % 100000) / 1000);
      const rest = major % 1000;
      if (crore) parts.push(`${amountIntToIndianWords(crore)} Crore`);
      if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
      if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
      if (rest) parts.push(threeDigitsToWords(rest));
    } else {
      const billion = Math.floor(major / 1000000000);
      const million = Math.floor((major % 1000000000) / 1000000);
      const thousand = Math.floor((major % 1000000) / 1000);
      const rest = major % 1000;
      if (billion) parts.push(`${threeDigitsToWords(billion)} Billion`);
      if (million) parts.push(`${threeDigitsToWords(million)} Million`);
      if (thousand) parts.push(`${threeDigitsToWords(thousand)} Thousand`);
      if (rest) parts.push(threeDigitsToWords(rest));
    }
  }

  const prefix = paise < 0 ? 'Minus ' : '';
  const majorStr = parts.length ? `${parts.join(' ')} ${majorLabel}` : '';
  const minorStr = minor > 0 ? `${twoDigitsToWords(minor)} ${minorLabel}` : '';
  if (majorStr && minorStr) return `${prefix}${majorStr} and ${minorStr} Only`;
  return `${prefix}${majorStr || minorStr} Only`;
}

function amountIntToIndianWords(n: number): string {
  if (n < 100) return twoDigitsToWords(n);
  if (n < 1000) return threeDigitsToWords(n);
  const thousand = Math.floor(n / 1000);
  const rest = n % 1000;
  return rest
    ? `${amountIntToIndianWords(thousand)} Thousand ${threeDigitsToWords(rest)}`
    : `${amountIntToIndianWords(thousand)} Thousand`;
}

/** Format YYYY-MM-DD consistently to DD/MM/YYYY for Indian invoices */
export function formatDateIN(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** Format YYYY-MM-DD to editorial "01 Jan 2027" format */
export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
  return `${parts[2]} ${SHORT_MONTHS[monthIdx]} ${parts[0]}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const GUJARATI_DIGITS = ['૦', '૧', '૨', '૩', '૪', '૫', '૬', '૭', '૮', '૯'];

export function toGujaratiDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => GUJARATI_DIGITS[Number(d)]);
}
