import type { Category } from '../core/categories';

/** Built-in labelled merchants for the Lab self-test (easy and tricky). Run with NO rules pre-pass. */
export const SELF_TEST: [string, Category][] = [
  ['STARBUCKS', 'Dining'], ['TRADER JOES', 'Groceries'], ['SHELL OIL', 'Transport'], ['NETFLIX', 'Subscriptions'],
  ['OAKRIDGE APTS RENT', 'Housing'], ['CITY POWER & LIGHT', 'Utilities'], ['CVS PHARMACY', 'Health'], ['AMC THEATRES', 'Entertainment'],
  ['DELTA AIR LINES', 'Travel'], ['MONTHLY MAINTENANCE FEE', 'Fees'], ['AMAZON MKTP', 'Shopping'], ['KROGER', 'Groceries'],
  ['CHIPOTLE', 'Dining'], ['UBER TRIP', 'Transport'], ['SPOTIFY', 'Subscriptions'], ['QUICKLINK INTERNET', 'Utilities'],
  ['HARBOR DENTAL GROUP', 'Health'], ['MARRIOTT HOTELS', 'Travel'], ['BEST BUY', 'Shopping'], ['OVERDRAFT FEE', 'Fees'],
  ['BLUE DOOR', 'Dining'], ['MAMAS', 'Dining'], ['SUNRISE BAKERY', 'Dining'], ['GOLDEN WOK', 'Dining'],
  ['LUMEN PILATES', 'Health'], ['LINDEN GOODS', 'Shopping'], ['METRO TRANSIT FARE', 'Transport'], ['WHOLE FOODS MKT', 'Groceries'],
  ['HULU', 'Subscriptions'], ['ICLOUD STORAGE', 'Subscriptions'], ['PLANET FITNESS', 'Health'], ['STEAM GAMES', 'Entertainment'],
  ['AIRBNB', 'Travel'], ['METRO WATER SERVICE', 'Utilities'], ['IKEA CANTON', 'Shopping'], ['ATM WITHDRAWAL FEE', 'Fees'],
  ['LYFT RIDE', 'Transport'], ['DOORDASH PIZZA PALACE', 'Dining'], ['TICKETMASTER', 'Entertainment'], ['SAFEWAY', 'Groceries'],
];

export interface SelfTestRow { merchant: string; expected: Category; got: Category; ms: number }
export interface SelfTestResult { when: number; accuracy: number; avgMs: number; totalMs: number; n: number; rows: SelfTestRow[] }

const KEY = 'lz.lastSelfTest';
export function saveSelfTest(r: SelfTestResult): void { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* ignore */ } }
export function loadSelfTest(): SelfTestResult | null {
  try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as SelfTestResult) : null; } catch { return null; }
}
