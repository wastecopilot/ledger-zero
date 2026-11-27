import type { Currency } from './csv';

const PATTERNS: [Currency, RegExp][] = [
  ['INR', /₹|\brs\.?(?=\s|\d|$|[^a-z])|\binr\b|\brupees?\b/i],
  ['USD', /\$|\busd\b|\bdollars?\b/i],
  ['EUR', /€|\beur\b|\beuros?\b/i],
  ['GBP', /£|\bgbp\b|\bpounds?\b/i],
];

/** Currencies a question mentions, by symbol, code or word ("60 Rs", "₹500", "rupees", "$20", "INR"...). */
export function currenciesMentioned(text: string): Currency[] {
  return PATTERNS.filter(([, re]) => re.test(text)).map(([c]) => c);
}

const NAME: Record<Currency, { statement: string; ask: string }> = {
  INR: { statement: 'rupees', ask: 'rupees' },
  USD: { statement: 'US dollars', ask: 'dollars' },
  EUR: { statement: 'euros', ask: 'euros' },
  GBP: { statement: 'British pounds', ask: 'pounds' },
};

/**
 * Local check before anything is sent: a question naming a different currency from the statement is not sent.
 * Returns the plain message to show, or null when the question may be sent (same currency, or none named).
 */
export function currencyMismatchMessage(question: string, statement: Currency): string | null {
  const other = currenciesMentioned(question).filter((c) => c !== statement);
  if (!other.length) return null;
  return `Your statement is in ${NAME[statement].statement}, so please ask using ${NAME[statement].ask}.`;
}
