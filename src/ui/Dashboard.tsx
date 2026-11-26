import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CATEGORIES, NON_SPEND, type Category } from '../core/categories';
import { isSubscription } from '../core/recurring';
import { perMonth } from '../core/aggregate';
import { loadSelfTest } from '../data/selftest';
import { Coach } from './Coach';
import { Link, Notice } from './common';
import { CAT_COLORS, money, money2, moneyCompact, monthLabel, pct } from './format';
import type { Ledger } from './useLedger';

const SRC = { rules: 'Rules', ai: 'On-device AI', user: 'You', default: 'Unsorted' } as const;

export function Dashboard({ ledger, aiConfigured }: { ledger: Ledger; aiConfigured: boolean }) {
  const { summary: s, recurring, txns } = ledger;
  const subs = recurring.filter(isSubscription);
  const catData = useMemo(() => CATEGORIES.filter((c) => !NON_SPEND.includes(c) && s.byCategory[c] > 0).map((c) => ({ name: c, value: s.byCategory[c] })).sort((a, b) => b.value - a.value), [s]);
  const trend = s.monthly.map((m) => ({ month: monthLabel(m.month), Spend: m.spend, Income: m.income, days: m.days }));
  const period = s.periodDays < 45 ? `${s.periodDays} days` : `${(Math.round(s.monthsCovered * 10) / 10)} months (${s.periodDays} days)`;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="display text-3xl">Your money, sorted on this laptop</h1><p className="text-sm text-muted">{ledger.fileName} · {txns.length} transactions · {period}</p></div>
        <button className="btn btn-ghost" onClick={ledger.reset}>Load another file</button>
      </div>

      {!ledger.usedAI && <Notice tone="warn" title="Sorted with rules only">On-device AI was not used, so merchants the rules don't know are in "Other". Fix any row below; corrections are remembered on this laptop.</Notice>}
      {ledger.aiError && <Notice tone="warn" title="On-device AI stopped early">{ledger.aiError}. Remaining merchants are in "Other". Nothing was sent to the cloud.</Notice>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card label="Total spend" value={money(s.totalSpend)} sub={`${money(perMonth(s, s.totalSpend))} per 30 days`} />
        <Card label="Total income" value={money(s.totalIncome)} sub={s.totalIncome ? `${money(perMonth(s, s.totalIncome))} per 30 days` : 'No income found'} />
        <Card label="Savings rate" value={s.totalIncome > 0 ? pct(s.savingsRate) : 'n/a'} sub={s.totalIncome > 0 ? 'of income kept' : 'needs income rows'} tone={s.savingsRate < 0 ? 'warn' : 'good'} />
        <Card label="Subscriptions" value={String(s.subscriptionCount)} sub={`${money2(s.subscriptionMonthly)} / month`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6" aria-labelledby="cat-h">
          <h2 id="cat-h" className="font-semibold">Spending by category</h2>
          {catData.length === 0 ? <p className="mt-4 text-sm text-muted">No spending found in this file.</p> : (
            <div className="mt-2 flex flex-col items-center gap-4 md:flex-row">
              <div role="img" aria-label={`Donut chart. Top categories: ${catData.slice(0, 3).map((c) => `${c.name} ${money(c.value)}`).join(', ')}`} className="h-52 w-52 shrink-0">
                <ResponsiveContainer><PieChart><Pie data={catData} dataKey="value" innerRadius={55} outerRadius={90} paddingAngle={2} isAnimationActive={false}>
                  {catData.map((d) => <Cell key={d.name} fill={CAT_COLORS[d.name as Category]} />)}
                </Pie><Tooltip formatter={(v) => money2(Number(v))} /></PieChart></ResponsiveContainer>
              </div>
              <ul className="w-full space-y-1.5 text-sm">
                {catData.map((d) => (
                  <li key={d.name} className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLORS[d.name as Category] }} /><span className="flex-1">{d.name}</span><span className="num font-semibold">{money(d.value)}</span><span className="num w-10 text-right text-muted">{pct((d.value / s.totalSpend) * 100)}</span></li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card p-6" aria-labelledby="tr-h">
          <h2 id="tr-h" className="font-semibold">Monthly trend</h2>
          <div role="img" aria-label={`Bar chart of income and spend for ${s.months.length} calendar months`} className="mt-4 h-60">
            <ResponsiveContainer><BarChart data={trend}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e0d4" /><XAxis dataKey="month" tickLine={false} /><YAxis tickFormatter={(v) => moneyCompact(Number(v))} tickLine={false} axisLine={false} width={64} />
              <Tooltip formatter={(v) => money2(Number(v))} labelFormatter={(l, p) => { const d = (p?.[0]?.payload as { days?: number } | undefined)?.days; return d != null && d < 25 ? `${l} (partial: ${d} days)` : String(l); }} /><Legend />
              <Bar dataKey="Income" fill="#0f6b5c" radius={[6, 6, 0, 0]} isAnimationActive={false} /><Bar dataKey="Spend" fill="#c76a2b" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart></ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="card p-6" aria-labelledby="sub-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="sub-h" className="font-semibold">Recurring subscriptions</h2>
          {subs.length > 0 && <p className="num text-sm text-muted">{money2(s.subscriptionMonthly)} / month · <span className="font-semibold text-warm">{money(s.subscriptionMonthly * 12)} / year</span></p>}</div>
        {subs.length === 0 ? <p className="mt-3 text-sm text-muted">{s.periodDays < 45 ? `This statement covers ${s.periodDays} days. Subscriptions need the same charge in at least two different months. Try a statement with 3 months.` : 'No recurring charges found (needs the same merchant in at least 2 months at a steady amount).'}</p> : (
          <ul className="mt-3 divide-y divide-line">
            {subs.map((r) => (
              <motion.li key={r.merchant} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="h-2.5 w-2.5 rounded-full" aria-hidden style={{ background: CAT_COLORS[r.category] }} />
                <span className="flex-1 font-medium">{r.merchant}<span className="ml-2 text-xs font-normal text-muted">{r.category} · {r.months} months</span></span>
                <span className="num">{money2(r.monthly)}<span className="text-muted">/mo</span></span><span className="num w-24 text-right text-muted">{money(r.annual)}/yr</span>
              </motion.li>
            ))}
          </ul>
        )}
      </section>

      <Coach ledger={ledger} aiConfigured={aiConfigured} />
      <Evidence />
      <Transactions ledger={ledger} />
    </div>
  );
}

function Card({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'good' | 'warn' }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`display num mt-1 text-4xl ${tone === 'warn' ? 'text-danger' : ''}`}>{value}</p>
      <p className="num mt-1 text-sm text-muted">{sub}</p>
    </motion.div>
  );
}

function Evidence() {
  const r = loadSelfTest();
  return (
    <section className="card p-6" aria-labelledby="ev-h">
      <h2 id="ev-h" className="font-semibold">Evidence: on-device AI on this laptop</h2>
      {r ? (
        <>
          <div className="mt-3 grid grid-cols-3 gap-4 text-center">
            <div><p className="display num text-3xl">{r.accuracy}%</p><p className="text-xs text-muted">accuracy on {r.n} labelled merchants</p></div>
            <div><p className="display num text-3xl">{r.avgMs} ms</p><p className="text-xs text-muted">average per merchant</p></div>
            <div><p className="display num text-3xl">{(r.totalMs / 1000).toFixed(1)} s</p><p className="text-xs text-muted">total, no rules shortcut</p></div>
          </div>
          <p className="mt-3 text-xs text-muted">Last self-test: {new Date(r.when).toLocaleString()}. <Link to="/lab" className="underline">Re-run in the Lab</Link></p>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">No self-test result yet. <Link to="/lab" className="font-semibold text-accent underline">Run the self-test</Link> to measure accuracy and speed on this laptop.</p>
      )}
    </section>
  );
}

function Transactions({ ledger }: { ledger: Ledger }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'All' | Category>('All');
  const [limit, setLimit] = useState(50);
  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return ledger.txns.filter((t) => (cat === 'All' || t.category === cat) && (!ql || t.description.toLowerCase().includes(ql) || t.merchant.toLowerCase().includes(ql))).sort((a, b) => b.date.localeCompare(a.date));
  }, [ledger.txns, q, cat]);
  return (
    <section className="card p-6" aria-labelledby="tx-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="tx-h" className="font-semibold">Transactions</h2><p className="text-xs text-muted">Changing a category updates every row from that merchant and is remembered on this laptop only.</p></div>
        <div className="flex gap-2">
          <input aria-label="Search merchants and descriptions" className="input w-48" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(50); }} />
          <select aria-label="Filter by category" className="input w-40" value={cat} onChange={(e) => { setCat(e.target.value as 'All' | Category); setLimit(50); }}><option>All</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm"><caption className="sr-only">Transactions with editable category</caption>
          <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Date</th><th>Merchant</th><th className="text-right">Amount</th><th className="pl-4">Category</th><th>Sorted by</th></tr></thead>
          <tbody>
            {rows.slice(0, limit).map((t) => (
              <tr key={t.id} className="border-t border-line">
                <td className="num whitespace-nowrap py-1.5">{t.date}</td><td className="max-w-xs" title={t.description}>
                  <details><summary className="cursor-pointer list-none font-medium">{t.merchant.replace(/\s*\([^)]*\)\s*$/, '')}</summary>
                    <p className="mt-0.5 break-all text-xs text-muted">{t.description}</p></details></td>
                <td className={`num text-right ${t.amount > 0 ? 'text-accent-dark' : ''}`}>{money2(t.amount)}</td>
                <td className="pl-4"><select aria-label={`Category for ${t.merchant}`} className="rounded-md border border-line bg-white px-1.5 py-1 text-sm" value={t.category} onChange={(e) => void ledger.correct(t.merchant, e.target.value as Category)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></td>
                <td className="text-xs text-muted">{SRC[t.source]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="py-6 text-center text-sm text-muted">No transactions match.</p>}
      </div>
      {rows.length > limit && <button className="btn btn-ghost mt-3" onClick={() => setLimit(limit + 100)}>Show more ({rows.length - limit} left)</button>}
    </section>
  );
}
