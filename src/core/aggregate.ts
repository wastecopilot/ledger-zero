import { CATEGORIES, NON_SPEND, type Category, type Txn } from './categories';
import { isSubscription, type Recurring } from './recurring';

export interface MonthRow { month: string; spend: number; income: number; byCategory: Partial<Record<Category, number>> }
export interface Summary {
  months: string[]; monthly: MonthRow[];
  totalSpend: number; totalIncome: number; savingsRate: number; // percent, may be negative
  byCategory: Record<Category, number>;
  subscriptionCount: number; subscriptionMonthly: number;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

export function aggregate(txns: Txn[], recurring: Recurring[]): Summary {
  const rows = new Map<string, MonthRow>();
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  for (const t of txns) {
    const month = t.date.slice(0, 7);
    const row = rows.get(month) ?? { month, spend: 0, income: 0, byCategory: {} };
    rows.set(month, row);
    if (t.category === 'Income') { if (t.amount > 0) row.income += t.amount; continue; }
    if (NON_SPEND.includes(t.category)) continue;
    const v = -t.amount; // refunds reduce spend
    row.spend += v; row.byCategory[t.category] = (row.byCategory[t.category] ?? 0) + v;
    byCategory[t.category] += v;
  }
  const monthly = [...rows.values()].sort((a, b) => a.month.localeCompare(b.month)).map((m) => ({
    month: m.month, spend: r2(m.spend), income: r2(m.income),
    byCategory: Object.fromEntries(Object.entries(m.byCategory).map(([k, v]) => [k, r2(v as number)])) as Partial<Record<Category, number>>,
  }));
  const totalSpend = r2(monthly.reduce((a, m) => a + m.spend, 0));
  const totalIncome = r2(monthly.reduce((a, m) => a + m.income, 0));
  for (const c of CATEGORIES) byCategory[c] = r2(byCategory[c]);
  const subs = recurring.filter(isSubscription);
  return {
    months: monthly.map((m) => m.month), monthly, totalSpend, totalIncome,
    savingsRate: totalIncome > 0 ? r2(((totalIncome - totalSpend) / totalIncome) * 100) : 0,
    byCategory, subscriptionCount: subs.length, subscriptionMonthly: r2(subs.reduce((a, s) => a + s.monthly, 0)),
  };
}
