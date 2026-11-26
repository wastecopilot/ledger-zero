import type { Category } from '../core/categories';
import type { Currency } from '../core/csv';

/** The one place money is formatted. INR uses en-IN grouping (1,19,747). */
export function formatMoney(n: number, currency: Currency, digits = 0, compact = false): string {
  const locale = currency === 'INR' ? 'en-IN' : currency === 'GBP' ? 'en-GB' : currency === 'EUR' ? 'en-IE' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency', currency, minimumFractionDigits: compact ? 0 : digits, maximumFractionDigits: compact ? 1 : digits,
    ...(compact ? { notation: 'compact' as const } : {}),
  }).format(n);
}
let displayCurrency: Currency = 'USD';
export const setDisplayCurrency = (c: Currency) => { displayCurrency = c; };
export const currencySymbol = () => formatMoney(0, displayCurrency).replace(/[\d.,\s]/g, '');
export const money = (n: number, digits = 0) => formatMoney(n, displayCurrency, digits);
export const money2 = (n: number) => money(n, 2);
export const moneyCompact = (n: number) => formatMoney(n, displayCurrency, 0, true);
export const pct = (n: number) => `${Math.round(n)}%`;
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
};
export const kb = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);

export const CAT_COLORS: Record<Category, string> = {
  Groceries: '#3f8f6b', Dining: '#c76a2b', Transport: '#4c7aa8', Shopping: '#8b5e83', Subscriptions: '#0f6b5c',
  Housing: '#6b7a3c', Utilities: '#b08a2e', Health: '#c0556b', Entertainment: '#7d6bb0', Travel: '#2f8da0',
  Fees: '#8a8a82', Transfers: '#a8a28f', Income: '#2d7d46', Other: '#6f6a5c',
};
