export const CATEGORIES = [
  'Groceries', 'Dining', 'Transport', 'Shopping', 'Subscriptions', 'Housing', 'Utilities',
  'Health', 'Entertainment', 'Travel', 'Fees', 'Transfers', 'Income', 'Other',
] as const;
export type Category = (typeof CATEGORIES)[number];
export const isCategory = (x: unknown): x is Category => typeof x === 'string' && (CATEGORIES as readonly string[]).includes(x);
/** Categories that are not "spending" for budgeting purposes. */
export const NON_SPEND: readonly Category[] = ['Income', 'Transfers'];

/** ai = sorted by an on-device call in this run; cache = remembered from an earlier on-device run (no call made). */
export type Source = 'rules' | 'ai' | 'cache' | 'user' | 'default';
export interface RawTxn { id: number; date: string; description: string; amount: number }
export interface Txn extends RawTxn { merchant: string; category: Category; source: Source }
