import { CATEGORIES, NON_SPEND, type Category, type Txn } from './categories';
import { isSubscription, type Recurring } from './recurring';

/** Calendar-month bucket. `days` = how many days of the statement period fall in it (under 25 = partial). */
export interface MonthRow { month: string; spend: number; income: number; days: number; byCategory: Partial<Record<Category, number>> }
export interface Summary {
  months: string[]; monthly: MonthRow[];
  /** last date - first date + 1 */
  periodDays: number;
  /** periodDays / 30.4375: the divisor for every "per month" figure */
  monthsCovered: number;
  totalSpend: number; totalIncome: number; savingsRate: number; // percent, may be negative
  byCategory: Record<Category, number>;
  subscriptionCount: number; subscriptionMonthly: number;
}
export const DAYS_PER_MONTH = 30.4375;
const r2 = (n: number) => Math.round(n * 100) / 100;
const dayNum = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);

export function aggregate(txns: Txn[], recurring: Recurring[]): Summary {
  const rows = new Map<string, Omit<MonthRow, 'days'>>();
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
  const dates = txns.map((t) => t.date).sort();
  const first = dates.length ? dayNum(dates[0]) : 0, last = dates.length ? dayNum(dates[dates.length - 1]) : 0;
  const periodDays = dates.length ? last - first + 1 : 0;
  const monthly = [...rows.values()].sort((a, b) => a.month.localeCompare(b.month)).map((m) => {
    const [y, mo] = m.month.split('-').map(Number);
    const ms = Date.UTC(y, mo - 1, 1) / 86400000, me = Date.UTC(y, mo, 1) / 86400000 - 1;
    return {
      month: m.month, spend: r2(m.spend), income: r2(m.income), days: Math.max(0, Math.min(me, last) - Math.max(ms, first) + 1),
      byCategory: Object.fromEntries(Object.entries(m.byCategory).map(([k, v]) => [k, r2(v as number)])) as Partial<Record<Category, number>>,
    };
  });
  const totalSpend = r2(monthly.reduce((a, m) => a + m.spend, 0));
  const totalIncome = r2(monthly.reduce((a, m) => a + m.income, 0));
  for (const c of CATEGORIES) byCategory[c] = r2(byCategory[c]);
  const subs = recurring.filter(isSubscription);
  return {
    months: monthly.map((m) => m.month), monthly, periodDays, monthsCovered: periodDays / DAYS_PER_MONTH, totalSpend, totalIncome,
    // a ratio over the same period, so it does not depend on the period length
    savingsRate: totalIncome > 0 ? r2(((totalIncome - totalSpend) / totalIncome) * 100) : 0,
    byCategory, subscriptionCount: subs.length, subscriptionMonthly: r2(subs.reduce((a, s) => a + s.monthly, 0)),
  };
}

/** Per-30-day average over the real statement period (never divide by the count of calendar months). */
export const perMonth = (s: Summary, total: number) => total / Math.max(s.monthsCovered, 1 / DAYS_PER_MONTH);
