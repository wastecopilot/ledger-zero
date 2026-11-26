import type { Category, Txn } from './categories';

export interface Recurring {
  merchant: string; category: Category; monthly: number; annual: number;
  occurrences: number; months: number; lastDate: string;
}
const NOT_SUBS: Category[] = ['Fees', 'Transfers', 'Income', 'Housing', 'Utilities'];
const dayNum = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Same normalized merchant, >= 2 different months, amount within ±10%, roughly monthly. */
export function detectRecurring(txns: Txn[]): Recurring[] {
  const groups = new Map<string, Txn[]>();
  for (const t of txns) {
    if (t.amount >= 0 || NOT_SUBS.includes(t.category)) continue; // bills, fees and transfers are never subscriptions
    const g = groups.get(t.merchant) ?? [];
    g.push(t); groups.set(t.merchant, g);
  }
  const out: Recurring[] = [];
  for (const [merchant, list] of groups) {
    const byMonth = new Map<string, Txn>();
    for (const t of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
      const k = t.date.slice(0, 7);
      if (!byMonth.has(k)) byMonth.set(k, t);
    }
    if (byMonth.size < 2) continue;
    const picks = [...byMonth.values()];
    const amts = picks.map((t) => Math.abs(t.amount));
    const med = median(amts);
    if (!amts.every((a) => Math.abs(a - med) <= med * 0.1)) continue;
    const gaps = picks.slice(1).map((t, i) => dayNum(t.date) - dayNum(picks[i].date));
    const g = median(gaps);
    if (g < 24 || g > 38) continue;
    // a merchant visited many times per month is a habit, not a subscription
    if (list.length > byMonth.size * 1.2) continue;
    out.push({
      merchant, category: picks[picks.length - 1].category,
      monthly: Math.round(med * 100) / 100, annual: Math.round(med * 12 * 100) / 100,
      occurrences: list.length, months: byMonth.size, lastDate: picks[picks.length - 1].date,
    });
  }
  return out.sort((a, b) => b.monthly - a.monthly);
}

export const isSubscription = (r: Recurring) => !NOT_SUBS.includes(r.category);
