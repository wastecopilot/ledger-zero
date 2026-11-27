import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, MessageCircleQuestion, PiggyBank, RefreshCw, Send, WifiOff } from 'lucide-react';
import { askCoach, ASK_REQUEST, generatePlan, PLAN_REQUEST, type Answer, type Plan } from '../ai/coach';
import { appCheckMessage, cloudErrorKind, friendlyError } from '../ai/errors';
import { configStatus } from '../ai/env';
import { loadRuntimeConfig } from '../ai/remoteConfig';
import type { RunResult } from '../ai/run';
import { buildPacket, validatePacket, type CloudPacket } from '../core/packet';
import { Disclaimer, Notice } from './common';
import { currencySymbol, formatMoney, money } from './format';
import { setShared, setTechError } from './store';
import type { Ledger } from './useLedger';
import { exampleQuestions, goalPlaceholders } from './goal';
import { currencyMismatchMessage } from '../core/currencyText';
import { anyGoalFilled, formatAmountInput, goalFromInputs, monthWindow, parseOptionalAmount, toYm } from './goal';

// Drop model caveats that repeat what the app already says (disclaimer, statement length).
const DUP = /financial advi|professional advi|not (a )?(licensed|certified)|statement (is |was )?(short|brief|only)|short statement|\b\d+[- ]days?\b|month-to-month|trend|limited (data|period|history)/i;

/** One short plain-English message per failure kind; never raw error text. Technical detail goes to Under the hood. */
function plain(e: unknown): string {
  if (e instanceof Error && e.name === 'PayloadGuardError') return e.message.replace('Blocked before sending: ', 'Not sent: ');
  if (e instanceof Error && e.name === 'CloudNotSetUpError') return 'The cloud coach is not set up on this deployment.';
  if (e instanceof Error && e.name === 'CloudDisabledError') return 'Savings plans are paused right now. Everything else keeps working.';
  setTechError(friendlyError(e));
  switch (cloudErrorKind(e)) {
    case 'app-check': return appCheckMessage(import.meta.env.DEV);
    case 'quota': return 'The cloud coach is busy right now. Please wait a minute.';
    case 'unavailable': return 'The cloud coach is temporarily unavailable.';
    case 'network': return "We couldn't reach the cloud coach. Check your connection.";
    default: return "We couldn't get your plan this time.";
  }
}

export function SavingsPlan({ ledger, aiConfigured, onShowShared }: { ledger: Ledger; aiConfigured: boolean; onShowShared: () => void }) {
  const [target, setTarget] = useState('');
  const [pAmt, setPAmt] = useState('');
  const [mm, setMm] = useState('');
  const [yy, setYy] = useState('');
  const win = useMemo(() => monthWindow(), []);
  const pMonth = toYm(yy, mm);
  const [question, setQuestion] = useState('');
  const [plan, setPlan] = useState<RunResult<Plan> | null>(null);
  const [planPacket, setPlanPacket] = useState<CloudPacket | null>(null);
  const [answer, setAnswer] = useState<{ q: string; r: RunResult<Answer>; packet: CloudPacket } | null>(null);
  const [busy, setBusy] = useState<'plan' | 'ask' | null>(null);
  const [err, setErr] = useState<{ kind: 'plan' | 'ask'; msg: string } | null>(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  useEffect(() => { if (aiConfigured && configStatus().cloudReady) void loadRuntimeConfig().then((c) => setEnabled(c.cloud_enabled)); }, [aiConfigured]);

  const merchants = useMemo(() => [...new Set(ledger.txns.map((t) => t.merchant))], [ledger.txns]);
  // Empty fields are never sent or used; placeholders are examples only.
  const goal = useMemo(() => goalFromInputs(target, pAmt, pMonth), [target, pAmt, pMonth]);
  const filled = anyGoalFilled(target, pAmt, mm, yy);
  // Nothing about the purchase is sent unless both the price and a month/year are set.
  const incomplete = (parseOptionalAmount(pAmt) != null) !== (pMonth !== '') || (mm !== '') !== (yy !== '');
  const packet = useMemo(() => buildPacket(ledger.summary, goal, ledger.currency), [ledger.summary, goal, ledger.currency]);
  const qTrim = question.trim();
  const qPacket = useMemo(() => buildPacket(ledger.summary, goal, ledger.currency, qTrim || undefined), [ledger.summary, goal, ledger.currency, qTrim]);
  const qGuard = useMemo(() => { if (!qTrim) return null; try { validatePacket(qPacket, merchants); return null; } catch (e) { return e instanceof Error ? e.message.replace('Blocked before sending: ', '') : String(e); } }, [qPacket, qTrim, merchants]);
  const sorting = !!ledger.live?.running;
  const cloudReady = configStatus().cloudReady;
  const canSend = aiConfigured && cloudReady && enabled && online && !sorting;
  const examples = exampleQuestions(ledger.currency);
  const ph = goalPlaceholders(ledger.currency);
  // A question naming another currency is never sent; the user sees this message at once.
  const currencyMsg = qTrim ? currencyMismatchMessage(qTrim, ledger.currency) : null;

  async function send(kind: 'plan' | 'ask') {
    setBusy(kind); setErr(null);
    try {
      if (kind === 'plan') {
        const r = await generatePlan(packet, merchants);
        setPlan(r); setPlanPacket(packet); setShared({ req: PLAN_REQUEST, packet, when: Date.now(), kind: 'savings plan' });
      } else {
        const r = await askCoach(qPacket, merchants);
        setAnswer({ q: qTrim, r, packet: qPacket }); setShared({ req: ASK_REQUEST, packet: qPacket, when: Date.now(), kind: 'question' });
      }
    } catch (e) { setErr({ kind, msg: plain(e) }); } finally { setBusy(null); }
  }

  const sym = currencySymbol();
  return (
    <section className="card overflow-hidden" aria-labelledby="plan-h">
      <div className="border-b border-line bg-paper-2/50 p-6">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-white" aria-hidden><PiggyBank size={20} /></span>
          <div><h2 id="plan-h" className="display text-2xl">Your savings plan</h2><p className="text-sm text-muted">Tell us your goal and get concrete moves for the next four weeks.</p></div></div>
      </div>
      <div className="space-y-6 p-6">
        {!aiConfigured && <Notice tone="warn" title="Savings plans aren't switched on for this copy yet">Your charts and categories still work. Setup steps are in the README.</Notice>}
        {aiConfigured && !cloudReady && <Notice tone="info" title="The cloud coach is not set up on this deployment">Sorting on your laptop and all charts still work. The savings plan needs the site's App Check key, which this deployment doesn't have.</Notice>}
        {aiConfigured && !enabled && <Notice tone="warn" title="Savings plans are paused right now">Everything else keeps working. Please check back later.</Notice>}
        {aiConfigured && !online && <Notice tone="info" title="You're offline" action={<button className="btn btn-ghost btn-sm" onClick={() => setOnline(navigator.onLine)}><RefreshCw size={14} /> Try again</button>}><WifiOff size={14} className="mr-1 inline" aria-hidden />Your charts still work. The savings plan needs a connection.</Notice>}

        <div className="grid gap-4 md:grid-cols-[1fr_1fr_1fr]">
          <label className="block"><span className="label">Save per month (optional)</span>
            <span className="field-ring flex items-center rounded-xl border border-line bg-white pl-3"><span className="text-muted" aria-hidden>{sym}</span>
              <input className="no-ring num w-full rounded-xl bg-transparent px-2 py-2.5" type="text" inputMode="numeric" autoComplete="off" placeholder={ph.save}
                value={target} onChange={(e) => setTarget(formatAmountInput(e.target.value))} /></span></label>
          <label className="block"><span className="label">Price of something you're saving for (optional)</span>
            <span className="field-ring flex items-center rounded-xl border border-line bg-white pl-3"><span className="text-muted" aria-hidden>{sym}</span>
              <input className="no-ring num w-full rounded-xl bg-transparent px-2 py-2.5" type="text" inputMode="numeric" autoComplete="off" placeholder={ph.price}
                value={pAmt} onChange={(e) => setPAmt(formatAmountInput(e.target.value))} /></span></label>
          <fieldset className="block"><legend className="label">Needed by (optional)</legend>
            <div className="flex gap-2">
              <select aria-label="Month" className="input" value={mm} onChange={(e) => setMm(e.target.value)}>
                <option value="">Month</option>
                {(yy ? win.monthsFor(Number(yy)) : Array.from({ length: 12 }, (_, i) => i + 1)).map((n) => <option key={n} value={String(n).padStart(2, '0')}>{new Date(2000, n - 1, 1).toLocaleDateString(undefined, { month: 'short' })}</option>)}
              </select>
              <select aria-label="Year" className="input" value={yy} onChange={(e) => { const y = e.target.value; setYy(y); if (y && mm && !win.monthsFor(Number(y)).includes(Number(mm))) setMm(''); }}>
                <option value="">Year</option>{win.years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
              </select>
            </div>
          </fieldset>
        </div>
        {incomplete && <p className="-mt-3 text-sm text-warm">Add both a price and a month and year to include the thing you're saving for. Until then it isn't sent.</p>}
        <div>
          <button className="btn btn-primary px-6" disabled={!canSend || busy !== null} onClick={() => void send('plan')}>
            {busy === 'plan' ? <><Loader2 size={16} className="animate-spin" /> Writing your plan…</> : <><PiggyBank size={16} /> {filled ? 'Plan for my goal' : 'Get my savings plan'}</>}
          </button>
          {sorting && <p className="mt-2 text-sm font-medium text-warm">Waiting for the AI to finish</p>}
          <p className="mt-2 text-sm text-muted">No goal? We'll suggest one from your numbers.</p>
          <p className="mt-1 text-sm text-muted">Only category totals are shared, never merchants or dates. <button className="link" onClick={onShowShared}>See exactly what</button></p>
        </div>
        {err?.kind === 'plan' && <Notice tone="error" action={<button className="btn btn-ghost btn-sm" onClick={() => void send('plan')}><RefreshCw size={14} /> Try again</button>}>{err.msg}</Notice>}
        {busy === 'plan' && <div className="grid gap-3 md:grid-cols-2" aria-hidden><div className="skeleton h-24" /><div className="skeleton h-24" /></div>}
        {plan && planPacket && <PlanView r={plan} packet={planPacket} />}

        <div className="border-t border-line pt-6">
          <h3 className="flex items-center gap-2 font-semibold"><MessageCircleQuestion size={18} className="text-accent" aria-hidden /> Ask a question</h3>
          <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (qTrim && !qGuard && !currencyMsg && canSend) void send('ask'); }}>
            <label htmlFor="q" className="sr-only">Your question (up to 300 characters)</label>
            <input id="q" className="input min-w-0 flex-1" maxLength={300} placeholder={examples[0]} value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={!canSend || busy !== null || !qTrim || !!qGuard || !!currencyMsg}>{busy === 'ask' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Ask</button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">{examples.map((x) => <button key={x} className="chip text-muted hover:border-accent hover:text-ink" onClick={() => setQuestion(x)}>{x}</button>)}</div>
          {sorting && <p className="mt-2 text-sm font-medium text-warm">Waiting for the AI to finish</p>}
          <p className="mt-2 text-xs text-muted">Please don't include shop names or account numbers. Your question is shared together with your totals.</p>
          {currencyMsg && <div className="mt-3"><Notice tone="warn">{currencyMsg}</Notice></div>}
          {!currencyMsg && qGuard && <div className="mt-3"><Notice tone="warn" title="We won't send this question">{qGuard}</Notice></div>}
          {err?.kind === 'ask' && <div className="mt-3"><Notice tone="error" action={<button className="btn btn-ghost btn-sm" onClick={() => void send('ask')}><RefreshCw size={14} /> Try again</button>}>{err.msg}</Notice></div>}
          {answer && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 rounded-2xl bg-paper p-5">
              <p className="text-sm text-muted">You asked: {answer.q}</p>
              <p className="mt-2 leading-relaxed">{answer.r.data.answer}</p>
              <Caveats items={answer.r.data.caveats} packet={answer.packet} />
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}

function Caveats({ items, packet }: { items: string[]; packet: CloudPacket }) {
  const kept = items.filter((c) => !DUP.test(c));
  return (
    <div className="mt-3 space-y-1 text-sm text-muted">
      {kept.length > 0 && <ul className="list-disc pl-5">{kept.map((c) => <li key={c}>{c}</li>)}</ul>}
      {packet.shortStatement && <p>Short statement ({packet.periodDays} days): treat this as rough guidance.</p>}
      <Disclaimer />
    </div>
  );
}

function PlanView({ r, packet }: { r: RunResult<Plan>; packet: CloudPacket }) {
  const p = r.data;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <div><h3 className="display text-2xl">{p.headline}</h3><p className="mt-1 max-w-3xl text-muted">{p.summary}</p></div>
      <ul className="grid gap-3 md:grid-cols-2">
        {p.moves.map((mv) => (
          <li key={mv.title} className="rounded-2xl border border-line bg-white p-4">
            <div className="flex items-baseline justify-between gap-3"><p className="font-semibold">{mv.title}</p>
              <p className="display num shrink-0 text-xl text-accent-dark">{money(mv.monthlySaving)}<span className="text-xs text-muted"> /mo</span></p></div>
            <p className="mt-1 text-sm text-muted">{mv.why}</p>
          </li>
        ))}
      </ul>
      {p.thirtyDayPlan.length > 0 && (
        <div className="rounded-2xl bg-paper p-5">
          <h4 className="font-semibold">Your next four weeks</h4>
          <ol className="mt-3 space-y-2.5">{p.thirtyDayPlan.map((w, i) => <li key={w.week + i} className="flex gap-3 text-sm"><span className="flex h-6 min-w-16 items-center justify-center rounded-full bg-warm-soft px-2 text-xs font-semibold text-warm">{w.week}</span><span>{w.action}</span></li>)}</ol>
        </div>
      )}
      <Caveats items={p.caveats} packet={packet} />
    </motion.div>
  );
}
