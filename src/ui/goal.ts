import type { Currency } from '../core/csv';
import { formatMoney } from './format';
import type { Goal } from '../core/packet';

const MAX_DIGITS = 9;

/** Keeps digits only (typed or pasted), drops leading zeros, max 9 digits. */
export const digitsOnly = (raw: string) => raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_DIGITS);

/** What an amount field shows while typing: digits with thousands grouping in the user's locale. */
export function formatAmountInput(raw: string, locale?: string): string {
  const d = digitsOnly(raw);
  return d ? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Number(d)) : '';
}

/** Parses an optional whole-number amount field. Empty means "not given" (placeholders are never values). */
export function parseOptionalAmount(s: string): number | null {
  const d = digitsOnly(s);
  if (!d) return null;
  const n = Number(d);
  return n > 0 ? n : null;
}

/** Month choices: this month up to 24 months ahead. */
export function monthWindow(now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const years = [y, y + 1, y + 2];
  const monthsFor = (year: number) => Array.from({ length: 12 }, (_, i) => i + 1).filter((mm) => (year === y ? mm >= m : year === y + 2 ? mm <= m : true));
  return { years, monthsFor };
}
export const toYm = (year: string, month: string) => (year && month ? `${year}-${month.padStart(2, '0')}` : '');

/** Builds the goal from the optional form fields; anything empty or incomplete is left out. */
export function goalFromInputs(target: string, amount: string, ym: string): Goal {
  const a = parseOptionalAmount(amount);
  const m = ym.trim();
  return {
    monthlySavingsTarget: parseOptionalAmount(target),
    purchase: a != null && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? { amount: a, month: m } : null,
  };
}

export const anyGoalFilled = (...fields: string[]) => fields.some((f) => f.trim() !== '');

/** The Ask box placeholder (first item) and the three example chips, sized for the statement's currency. */
export function exampleQuestions(currency: Currency): string[] {
  const n = currency === 'INR' ? [25000, 5000, 200000] : [1200, 300, 5000];
  const m = (x: number) => formatMoney(x, currency);
  return [`Can I afford a ${m(n[0])} trip in March?`, `How can I save ${m(n[1])} more a month?`, `How long to build a ${m(n[2])} emergency fund?`];
}

/** Example values for the goal form (placeholders are never sent). INR uses Indian digit grouping. */
export function goalPlaceholders(currency: Currency): { save: string; price: string } {
  const [save, price] = currency === 'INR' ? [5000, 25000] : [500, 1200];
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return { save: `e.g. ${save.toLocaleString(locale)}`, price: `e.g. ${price.toLocaleString(locale)}` };
}
