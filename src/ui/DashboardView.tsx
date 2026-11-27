import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, ArrowDownRight, ArrowUpRight, Download, FileUp, PieChart as PieIcon, Receipt, Repeat, Search, Sparkles, Wallet, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CATEGORIES, NON_SPEND, type Category } from '../core/categories';
import { perMonth } from '../core/aggregate';
import { displayName } from '../core/display';
import { buildExportCsv, exportFileName } from '../core/exportCsv';
import { isSubscription } from '../core/recurring';
import { Notice, Progress } from './common';
import { CAT_COLORS, money, money2, moneyCompact, monthLabel, pct } from './format';
import { SavingsPlan } from './SavingsPlan';
import type { Ledger } from './useLedger';

export const shortDate = (iso: string, withYear = false) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const cleanName = displayName;

export function DashboardView({ ledger, aiConfigured, onShowShared }: { ledger: Ledger; aiConfigured: boolean; onShowShared: () => void }) {
  const { summary: s, recurring, txns } = ledger;
  const subs = recurring.filter(isSubscription);
  const dates = useMemo(() => txns.map((t) => t.date).sort(), [txns]);
  const multiYear = dates.length > 0 && dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4);
  const range = dates.length ? `${shortDate(dates[0], multiYear)} – ${shortDate(dates[dates.length - 1], multiYear)}` : '';
  const catData = useMemo(() => CATEGORIES.filter((c) => !NON_SPEND.includes(c) && s.byCategory[c] > 0).map((c) => ({ name: c, value: s.byCategory[c] })).sort((a, b) => b.value - a.value), [s]);
  const trend = s.monthly.map((m) => ({ month: monthLabel(m.month), Spent: m.spend, Earned: m.income, days: m.days }));
  const saved = s.totalIncome - s.totalSpend;
  const yearlySubs = subs.reduce((a, r) => a + r.annual, 0);
  const biggest = useMemo(() => txns.filter((t) => t.amount < 0 && !NON_SPEND.includes(t.category)).sort((a, b) => a.amount - b.amount)[0], [txns]);

  const [withRaw, setWithRaw] = useState(false);
  const [toast, setToast] = useState(false);
  const [busyX, setBusyX] = useState(false);
  function save(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setToast(true); setTimeout(() => setToast(false), 4000);
  }
  const exportCsv = () => save(new Blob([buildExportCsv(txns, recurring, ledger.currency, withRaw)], { type: 'text/csv;charset=utf-8' }), exportFileName(txns, 'csv'));
  async function exportXlsx() {
    setBusyX(true);
    try {
      const { buildXlsx } = await import('../core/exportXlsx'); // loaded only on click, no network calls
      const bytes = await buildXlsx(txns, recurring, ledger.currency, withRaw);
      save(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), exportFileName(txns, 'xlsx'));
    } finally { setBusyX(false); }
  }
  const st = ledger.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{ledger.fileName}</p>
          <h1 className="display mt-1 text-4xl">Your money, {range} <span className="text-muted">· {s.periodDays} days</span></h1>
          {st && <p className="mt-1 text-sm text-muted">{[`${st.rules} sorted by rules`, `${st.ai} by private on-device AI`, st.cache ? `${st.cache} remembered from earlier` : '', st.user ? `${st.user} set by you` : ''].filter(Boolean).join(', ')}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" className="h-4 w-4 accent-[#0f6b5c]" checked={withRaw} onChange={(e) => setWithRaw(e.target.checked)} />Include original bank text</label>
          <button className="btn btn-primary btn-sm" disabled={busyX} onClick={() => void exportXlsx()}><Download size={15} /> {busyX ? 'Preparing…' : 'Download spreadsheet (.xlsx)'}</button>
          <button className="text-sm font-medium text-muted underline underline-offset-2 hover:text-ink" onClick={exportCsv}>Download CSV</button>
          <button className="btn btn-ghost btn-sm" onClick={ledger.reset}><FileUp size={15} /> Load another file</button>
        </div>
      </div>

      <LiveBanner ledger={ledger} />
      {!ledger.usedAI && (ledger.stats?.unsorted ?? 0) > 0 && <Notice tone="info" title="Basic mode">We sorted what we could with built-in rules. Anything we weren't sure about is under "Other". Change a category with one click and we'll remember it on this laptop.</Notice>}
      {ledger.aiError && <Notice tone="warn" title={ledger.aiError === 'Skipped by you' ? 'You skipped the rest of the sorting' : 'The on-device AI stopped partway'}>Some transactions are under "Other". You can fix them in the table below. Nothing was shared.</Notice>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi icon={ArrowDownRight} label="Spent" value={money(s.totalSpend)} sub={`${money(perMonth(s, s.totalSpend))} per 30 days`} />
        <Kpi icon={ArrowUpRight} label="Earned" value={money(s.totalIncome)} sub={s.totalIncome ? `${money(perMonth(s, s.totalIncome))} per 30 days` : 'No income in this file'} />
        {saved < 0 && s.totalIncome > 0
          ? <Kpi icon={Wallet} label="Overspent" value={money(-saved)} sub={`You spent more than you earned in these ${s.periodDays} days`} warn />
          : <Kpi icon={Wallet} label="Saved" value={s.totalIncome > 0 ? money(saved) : 'n/a'} sub={s.totalIncome > 0 ? (s.savingsRate >= -100 ? `${pct(s.savingsRate)} of what you earned` : 'of what you earned') : 'Needs income rows'} />}
        <Kpi icon={Repeat} label="Recurring charges" value={String(s.subscriptionCount)} sub={`${money2(s.subscriptionMonthly)} a month`} />
      </div>

      <section aria-label="Highlights" className="grid gap-4 md:grid-cols-3">
        {catData[0] && <Highlight icon={PieIcon} title={`${catData[0].name} is your biggest category`} body={`${money(catData[0].value)}, ${pct((catData[0].value / s.totalSpend) * 100)} of everything you spent.`} />}
        <Highlight icon={Repeat} title={subs.length ? `Recurring charges cost ${money(yearlySubs)} a year` : 'No recurring charges spotted'}
          body={subs.length ? `${subs.length} charge${subs.length === 1 ? '' : 's'} repeat every month. Worth a quick review.` : s.periodDays < 45 ? 'A statement covering three months finds them best.' : 'Nothing repeats at a steady amount each month.'} />
        {biggest && <Highlight icon={Receipt} title={`Biggest single expense: ${money(-biggest.amount)}`} body={`${cleanName(biggest.merchant)} on ${shortDate(biggest.date)} (${biggest.category}).`} />}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6" aria-labelledby="cat-h">
          <h2 id="cat-h" className="text-lg font-semibold">Where it went</h2>
          {catData.length === 0 ? <p className="mt-4 text-sm text-muted">No spending in this file.</p> : (
            <div className="mt-3 flex flex-col items-center gap-5 md:flex-row">
              <div role="img" aria-label={`Donut chart. Top categories: ${catData.slice(0, 3).map((c) => `${c.name} ${money(c.value)}`).join(', ')}`} className="relative h-52 w-52 shrink-0">
                <ResponsiveContainer><PieChart><Pie data={catData} dataKey="value" innerRadius={62} outerRadius={96} paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {catData.map((d) => <Cell key={d.name} fill={CAT_COLORS[d.name as Category]} />)}</Pie><Tooltip formatter={(v) => money2(Number(v))} /></PieChart></ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-xs text-muted">Spent</span><span className="display num text-xl">{money(s.totalSpend)}</span></div>
              </div>
              <ul className="w-full space-y-2 text-sm">
                {catData.map((d) => (
                  <li key={d.name} className="flex items-center gap-2.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLORS[d.name as Category] }} />
                    <span className="flex-1">{d.name}</span><span className="num font-semibold">{money(d.value)}</span><span className="num w-10 text-right text-muted">{pct((d.value / s.totalSpend) * 100)}</span></li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className="card p-6" aria-labelledby="tr-h">
          <h2 id="tr-h" className="text-lg font-semibold">Month by month</h2>
          <div role="img" aria-label={`Bar chart of money earned and spent across ${s.months.length} calendar months`} className="mt-4 h-64">
            <ResponsiveContainer><BarChart data={trend} barGap={4}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6e0d3" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} /><YAxis tickFormatter={(v) => moneyCompact(Number(v))} tickLine={false} axisLine={false} width={64} />
              <Tooltip formatter={(v) => money2(Number(v))} labelFormatter={(l, p) => { const d = (p?.[0]?.payload as { days?: number } | undefined)?.days; return d != null && d < 25 ? `${l} (partial: ${d} days)` : String(l); }} />
              <Legend iconType="circle" />
              <Bar dataKey="Earned" fill="#0f6b5c" radius={[6, 6, 0, 0]} isAnimationActive={false} /><Bar dataKey="Spent" fill="#c76a2b" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart></ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="card p-6" aria-labelledby="sub-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="sub-h" className="text-lg font-semibold">Recurring charges</h2>
          {subs.length > 0 && <p className="num text-sm text-muted">{money2(s.subscriptionMonthly)} a month · <span className="font-semibold text-warm">{money(yearlySubs)} a year</span></p>}</div>
        {subs.length === 0 ? <p className="mt-3 text-sm text-muted">{s.periodDays < 45 ? `This statement covers ${s.periodDays} days. Subscriptions need the same charge in at least two different months. Try a statement with 3 months.` : 'No recurring charges found (we look for the same charge at a steady amount in at least two months).'}</p> : (
          <ul className="mt-3 divide-y divide-line">
            {subs.map((r) => (
              <li key={r.merchant} className="flex items-center gap-3 py-3 text-sm">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: CAT_COLORS[r.category] }} aria-hidden><Repeat size={16} /></span>
                <span className="flex-1"><span className="font-semibold">{cleanName(r.merchant)}</span><span className="block text-xs text-muted">{r.category} · seen in {r.months} months</span></span>
                <span className="num text-right"><span className="font-semibold">{money2(r.monthly)}</span><span className="text-muted"> /mo</span><span className="block text-xs text-muted">{money(r.annual)} a year</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {toast && (
        <motion.div role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-2xl bg-ink px-5 py-3 text-sm text-white shadow-xl">
          <CheckCircle2 size={17} className="text-accent-soft" aria-hidden /> Saved to your downloads. This file never left your laptop.
        </motion.div>
      )}
      <SavingsPlan ledger={ledger} aiConfigured={aiConfigured} onShowShared={onShowShared} />
      <Transactions ledger={ledger} />
    </div>
  );
}

/** Live on-device sorting: rows and charts update after every small batch. */
function LiveBanner({ ledger }: { ledger: Ledger }) {
  const l = ledger.live;
  const [lastMove, setLastMove] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setLastMove(Date.now()); }, [l?.done, l?.running]);
  useEffect(() => { if (!l?.running) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [l?.running]);
  if (!l || l.dismissed) return null;
  if (l.running) {
    const stalled = now - lastMove > 45_000;
    return (
      <div role="status" aria-live="polite" className="sticky top-16 z-30 rounded-2xl border border-accent/30 bg-accent-soft/95 px-4 py-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-3">
          <Sparkles size={17} className="animate-pulse text-accent" aria-hidden />
          <p className="flex-1 text-sm font-semibold text-accent-dark">Gemini Nano is sorting {l.total} shops on this laptop… <span className="num">{l.done} of {l.total}</span></p>
          <button className="btn btn-ghost btn-sm" onClick={ledger.skipRest}>Stop</button>
        </div>
        <div className="mt-2"><Progress value={Math.max(3, (l.done / Math.max(1, l.total)) * 100)} label="On-device sorting progress" /></div>
        {stalled && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-warm">
            <span className="font-semibold">This is taking longer than usual.</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setLastMove(Date.now())}>Keep waiting</button>
            <button className="btn btn-ghost btn-sm" onClick={ledger.skipRest}>Stop</button>
          </div>
        )}
      </div>
    );
  }
  const st = ledger.stats;
  const other = ledger.txns.filter((t) => t.category === 'Other').length;
  return (
    <div role="status" className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-sm">
      <CheckCircle2 size={17} className="text-accent" aria-hidden />
      <p className="flex-1">Done: {st?.rules ?? 0} sorted by rules, {(st?.ai ?? 0) + (st?.cache ?? 0)} by on-device AI, {other} left as Other</p>
      <button className="rounded-lg p-1 text-muted hover:text-ink" aria-label="Dismiss" onClick={ledger.dismissLive}><X size={16} /></button>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, sub, warn }: { icon: typeof Wallet; label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card p-5">
      <p className="flex items-center gap-2 text-sm font-medium text-muted"><Icon size={16} className="text-accent" aria-hidden />{label}</p>
      <p className={`display num mt-2 text-3xl lg:text-4xl ${warn ? 'text-danger' : ''}`}>{value}</p>
      <p className="num mt-1 text-sm text-muted">{sub}</p>
    </motion.div>
  );
}

function Highlight({ icon: Icon, title, body }: { icon: typeof Wallet; title: string; body: string }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-line bg-gradient-to-br from-white to-paper-2/70 p-5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warm-soft text-warm" aria-hidden><Icon size={18} /></span>
      <div><p className="font-semibold">{title}</p><p className="mt-0.5 text-sm text-muted">{body}</p></div>
    </div>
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
        <div><h2 id="tx-h" className="text-lg font-semibold">Transactions</h2><p className="text-sm text-muted">Change a category and every transaction from that shop follows. We remember it on this laptop.</p></div>
        <div className="flex flex-wrap gap-2">
          <label className="relative"><span className="sr-only">Search</span><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input className="input w-52 pl-9" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(50); }} /></label>
          <select aria-label="Filter by category" className="input w-44" value={cat} onChange={(e) => { setCat(e.target.value as 'All' | Category); setLimit(50); }}>
            <option value="All">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm"><caption className="sr-only">Transactions with editable category</caption>
          <thead className="text-xs font-semibold uppercase tracking-wide text-muted"><tr><th className="py-2">Merchant</th><th>Date</th><th>Category</th><th className="text-right">Amount</th></tr></thead>
          <tbody>
            {rows.slice(0, limit).map((t) => (
              <tr key={t.id} className="border-t border-line align-top">
                <td className="max-w-xs py-2.5 pr-3" title={t.description}>
                  <details><summary className="flex cursor-pointer items-center gap-1.5 font-medium">{cleanName(t.merchant)}
                    {(t.source === 'ai' || t.source === 'cache') && <Sparkles size={13} className="shrink-0 text-warm-bright" aria-label="Sorted by on-device AI"><title>Sorted by on-device AI</title></Sparkles>}</summary>
                    <p className="mt-1 break-all text-xs text-muted">{t.description}</p></details>
                </td>
                <td className="num whitespace-nowrap py-2.5 text-muted">{shortDate(t.date)}</td>
                <td className="py-2">
                  <select aria-label={`Category for ${cleanName(t.merchant)}`} value={t.category} onChange={(e) => void ledger.correct(t.merchant, e.target.value as Category)}
                    className="cursor-pointer rounded-full border-0 py-1 pl-3 pr-7 text-xs font-semibold" style={{ background: `${CAT_COLORS[t.category]}1f`, color: CAT_COLORS[t.category] }}>
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                </td>
                <td className={`num whitespace-nowrap py-2.5 text-right font-medium ${t.amount > 0 ? 'text-accent-dark' : ''}`}>{t.amount > 0 ? '+' : ''}{money2(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="py-8 text-center text-sm text-muted">Nothing matches your search.</p>}
      </div>
      {rows.length > limit && <button className="btn btn-ghost btn-sm mt-4" onClick={() => setLimit(limit + 100)}>Show more ({rows.length - limit} left)</button>}
    </section>
  );
}
