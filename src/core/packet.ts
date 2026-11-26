import { CATEGORIES, type Category } from './categories';
import { perMonth, type Summary } from './aggregate';
import { CURRENCIES, type Currency } from './csv';

export interface Goal { monthlySavingsTarget: number | null; purchase: { amount: number; month: string } | null }
export interface CloudPacket {
  v: 1;
  currency: Currency;
  /** statement length in months (periodDays / 30.4375), 1 decimal */
  monthCount: number;
  periodDays: number;
  /** periodDays under 60: the UI adds a 'rough guidance' note itself */
  shortStatement: boolean;
  avgMonthlyIncome: number;
  avgMonthlySpend: number;
  savingsRatePct: number;
  categoryMonthlyAvg: Partial<Record<Category, number>>;
  monthly: { month: string; spend: number; income: number }[];
  subscriptions: { count: number; monthlyTotal: number };
  goal: Goal;
  question?: string;
}
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Every amount leaves the browser as a whole currency unit. */
const r0 = (n: number) => Math.round(n) || 0;

export function buildPacket(s: Summary, goal: Goal, currency: Currency, question?: string): CloudPacket {
  const categoryMonthlyAvg: Partial<Record<Category, number>> = {};
  for (const c of CATEGORIES) if (s.byCategory[c] > 0 && c !== 'Income' && c !== 'Transfers') categoryMonthlyAvg[c] = r0(perMonth(s, s.byCategory[c]));
  const q = question?.trim();
  return {
    v: 1, currency, monthCount: Math.round(s.monthsCovered * 10) / 10, periodDays: s.periodDays, shortStatement: s.periodDays < 60,
    avgMonthlyIncome: r0(perMonth(s, s.totalIncome)), avgMonthlySpend: r0(perMonth(s, s.totalSpend)), savingsRatePct: r2(s.savingsRate),
    categoryMonthlyAvg,
    monthly: s.monthly.map((m) => ({ month: m.month, spend: r0(m.spend), income: r0(m.income) })),
    subscriptions: { count: s.subscriptionCount, monthlyTotal: r0(s.subscriptionMonthly) },
    goal: {
      monthlySavingsTarget: goal.monthlySavingsTarget == null ? null : r0(goal.monthlySavingsTarget),
      purchase: goal.purchase ? { amount: r0(goal.purchase.amount), month: goal.purchase.month } : null,
    },
    ...(q ? { question: q } : {}),
  };
}

export class PayloadGuardError extends Error { constructor(msg: string) { super(msg); this.name = 'PayloadGuardError'; } }
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const fail = (m: string): never => { throw new PayloadGuardError(`Blocked before sending: ${m}`); };
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && Math.round(x * 100) / 100 === x && Math.abs(x) < 1e9;
const isWhole = (x: unknown): x is number => Number.isInteger(x) && Math.abs(x as number) < 1e9;
const isCount = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 100000;
const exactKeys = (o: object, allowed: string[], where: string, optional: string[] = []) => {
  for (const k of Object.keys(o)) if (!allowed.includes(k) && !optional.includes(k)) fail(`unexpected field "${k}" in ${where}`);
  for (const k of allowed) if (!(k in o)) fail(`missing field "${k}" in ${where}`);
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The single gate every outbound cloud payload passes through.
 * Whitelist only: fixed category names, rounded numbers, YYYY-MM labels, counts, goal numbers,
 * and one optional short user question (no long digit runs, no merchant names from the loaded file).
 */
export function validatePacket(p: unknown, merchants: string[] = []): CloudPacket {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return fail('payload is not an object');
  const o = p as Record<string, unknown>;
  exactKeys(o, ['v', 'currency', 'monthCount', 'periodDays', 'shortStatement', 'avgMonthlyIncome', 'avgMonthlySpend', 'savingsRatePct', 'categoryMonthlyAvg', 'monthly', 'subscriptions', 'goal'], 'packet', ['question']);
  if (o.v !== 1) fail('bad version');
  if (!(CURRENCIES as unknown[]).includes(o.currency)) fail('currency must be one of USD, INR, EUR, GBP');
  if (!isNum(o.monthCount) || (o.monthCount as number) < 0) fail('monthCount');
  if (!isCount(o.periodDays)) fail('periodDays must be a whole number of days');
  if (typeof o.shortStatement !== 'boolean') fail('shortStatement must be true or false');
  for (const k of ['avgMonthlyIncome', 'avgMonthlySpend']) if (!isWhole(o[k])) fail(`${k} must be a whole amount`);
  if (!isNum(o.savingsRatePct)) fail('savingsRatePct must be a rounded number');
  const cats = o.categoryMonthlyAvg as Record<string, unknown>;
  if (!cats || typeof cats !== 'object' || Array.isArray(cats)) fail('categoryMonthlyAvg');
  for (const [k, v] of Object.entries(cats)) {
    if (!(CATEGORIES as readonly string[]).includes(k)) fail(`category "${k}" is not in the fixed list`);
    if (!isWhole(v)) fail(`category amount for ${k} must be whole`);
  }
  if (!Array.isArray(o.monthly) || o.monthly.length > 60) fail('monthly');
  for (const m of o.monthly as Record<string, unknown>[]) {
    if (!m || typeof m !== 'object') fail('monthly row');
    exactKeys(m, ['month', 'spend', 'income'], 'monthly row');
    if (typeof m.month !== 'string' || !MONTH.test(m.month)) fail('month label must be YYYY-MM');
    if (!isWhole(m.spend) || !isWhole(m.income)) fail('monthly amounts must be whole');
  }
  const subs = o.subscriptions as Record<string, unknown>;
  if (!subs || typeof subs !== 'object') fail('subscriptions');
  exactKeys(subs, ['count', 'monthlyTotal'], 'subscriptions');
  if (!isCount(subs.count) || !isWhole(subs.monthlyTotal)) fail('subscription numbers');
  const goal = o.goal as Record<string, unknown>;
  if (!goal || typeof goal !== 'object') fail('goal');
  exactKeys(goal, ['monthlySavingsTarget', 'purchase'], 'goal');
  if (goal.monthlySavingsTarget !== null && !isWhole(goal.monthlySavingsTarget)) fail('savings target');
  if (goal.purchase !== null) {
    const pu = goal.purchase as Record<string, unknown>;
    if (!pu || typeof pu !== 'object') fail('purchase');
    exactKeys(pu, ['amount', 'month'], 'purchase');
    if (!isWhole(pu.amount) || typeof pu.month !== 'string' || !MONTH.test(pu.month)) fail('purchase values');
  }
  if ('question' in o && o.question !== undefined) {
    const q = o.question;
    if (typeof q !== 'string' || q.length === 0) return fail('question must be a non-empty string');
    if (q.length > 300) fail('question is longer than 300 characters');
    if (/\d{8,}/.test(q)) fail('question contains a long number (looks like an account or card number)');
    const lower = q.toLowerCase();
    for (const m of merchants.flatMap((x) => [x, x.replace(/\s*\(.*\)\s*$/, '')])) {
      const ml = m.trim().toLowerCase();
      if (ml.length < 3) continue;
      if (new RegExp(`(^|[^a-z0-9])${esc(ml)}($|[^a-z0-9])`).test(lower)) fail('question mentions a merchant from your statement');
    }
  }
  return p as CloudPacket;
}

export const packetBytes = (p: unknown) => new TextEncoder().encode(JSON.stringify(p)).length;
