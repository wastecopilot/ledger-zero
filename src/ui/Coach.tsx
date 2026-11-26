import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { askCoach, ASK_REQUEST, generatePlan, PLAN_REQUEST, type Answer, type Plan } from '../ai/coach';
import { friendlyError } from '../ai/errors';
import { loadRuntimeConfig } from '../ai/remoteConfig';
import { requestParts, type CloudRequest, type RunResult } from '../ai/run';
import { buildPacket, validatePacket, type CloudPacket } from '../core/packet';
import type { Ledger } from './useLedger';
import { Notice, RanOnBadge } from './common';
import { currencySymbol, formatMoney, kb, money } from './format';

const num = (s: string) => { const n = parseFloat(s.replace(/[$₹€£,\s]/g, '')); return Number.isFinite(n) && n >= 0 ? n : null; };

export function Coach({ ledger, aiConfigured }: { ledger: Ledger; aiConfigured: boolean }) {
  const [target, setTarget] = useState('');
  const [pAmt, setPAmt] = useState('');
  const [pMonth, setPMonth] = useState('');
  const [question, setQuestion] = useState('');
  const [plan, setPlan] = useState<RunResult<Plan> | null>(null);
  const [answer, setAnswer] = useState<{ q: string; r: RunResult<Answer> } | null>(null);
  const [busy, setBusy] = useState<'plan' | 'ask' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  useEffect(() => { if (aiConfigured) void loadRuntimeConfig().then((c) => setEnabled(c.cloud_enabled)); }, [aiConfigured]);

  const merchants = useMemo(() => [...new Set(ledger.txns.map((t) => t.merchant))], [ledger.txns]);
  const goal = useMemo(() => {
    const amount = num(pAmt);
    return { monthlySavingsTarget: num(target), purchase: amount != null && amount > 0 && /^\d{4}-\d{2}$/.test(pMonth) ? { amount, month: pMonth } : null };
  }, [target, pAmt, pMonth]);
  const packet: CloudPacket = useMemo(() => buildPacket(ledger.summary, goal, ledger.currency), [ledger.summary, goal, ledger.currency]);
  const qTrim = question.trim();
  const qPacket: CloudPacket = useMemo(() => buildPacket(ledger.summary, goal, ledger.currency, qTrim || undefined), [ledger.summary, goal, ledger.currency, qTrim]);
  const guard = (p: CloudPacket) => { try { validatePacket(p, merchants); return null; } catch (e) { return e instanceof Error ? e.message : String(e); } };
  const planGuard = guard(packet);
  const qGuard = qTrim ? guard(qPacket) : null;
  const canSend = aiConfigured && enabled && online;

  async function send(kind: 'plan' | 'ask') {
    setBusy(kind); setErr(null);
    try {
      if (kind === 'plan') setPlan(await generatePlan(packet, merchants));
      else setAnswer({ q: qTrim, r: await askCoach(qPacket, merchants) });
    } catch (e) { setErr(friendlyError(e)); } finally { setBusy(null); }
  }

  return (
    <section className="card space-y-6 p-6" aria-labelledby="coach-h">
      <div>
        <h2 id="coach-h" className="display text-2xl">Cloud coach</h2>
        <p className="mt-1 text-sm text-muted">Gemini writes the plan from anonymous totals only, in your statement's currency. It never sees a transaction.</p>
      </div>

      {!aiConfigured && <Notice tone="warn" title="Firebase keys missing, see SETUP.md">The cloud coach is switched off until keys are added.</Notice>}
      {aiConfigured && !enabled && <Notice tone="warn" title="Coach paused">The cloud coach is switched off right now (remote kill switch). Everything else keeps working.</Notice>}
      {aiConfigured && !online && <Notice tone="info" title="You're offline">Sorting still works on your laptop. The savings plan needs a connection. <button className="underline" onClick={() => setOnline(navigator.onLine)}>Retry</button></Notice>}

      <div className="grid gap-4 md:grid-cols-3">
        <div><label className="label" htmlFor="g-target">Monthly savings target ({currencySymbol()})</label><input id="g-target" className="input num" inputMode="decimal" placeholder="e.g. 500" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
        <div><label className="label" htmlFor="g-amt">Planned purchase ({currencySymbol()}, optional)</label><input id="g-amt" className="input num" inputMode="decimal" placeholder="e.g. 1200" value={pAmt} onChange={(e) => setPAmt(e.target.value)} /></div>
        <div><label className="label" htmlFor="g-month">Purchase month</label><input id="g-month" type="month" className="input" value={pMonth} onChange={(e) => setPMonth(e.target.value)} /></div>
      </div>

      <div className="rounded-2xl border border-accent/30 bg-accent-soft/50 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">What the cloud will see</h3>
        </div>
        <Sizes req={PLAN_REQUEST} packet={packet} />
        <pre className="num mt-2 max-h-56 overflow-auto rounded-lg bg-white p-3 text-xs leading-relaxed" tabIndex={0} aria-label="Exact data that will be sent to the cloud">{JSON.stringify(packet, null, 2)}</pre>
        <p className="mt-2 text-sm font-semibold text-accent-dark">These totals are the only things leaving your laptop.</p>
        <FullRequest req={PLAN_REQUEST} packet={packet} />
        {planGuard && <div className="mt-2"><Notice tone="error">{planGuard}</Notice></div>}
        <button className="btn btn-primary mt-3" disabled={!canSend || busy !== null || !!planGuard} onClick={() => void send('plan')}>
          {busy === 'plan' ? 'Asking Gemini…' : 'Send these totals to Gemini'}
        </button>
      </div>

      {err && <Notice tone="error" title="The cloud call did not complete">{err} <button className="ml-1 underline" onClick={() => void send(busy === 'ask' || (!plan && answer) ? 'ask' : 'plan')}>Retry</button></Notice>}

      {plan && <PlanView r={plan} short={packet.shortStatement} days={packet.periodDays} />}

      <div className="border-t border-line pt-6">
        <h3 className="font-semibold">Ask a question</h3>
        <label className="label mt-2" htmlFor="q">Max 300 characters. Don't include merchant names or long numbers.</label>
        <div className="flex flex-wrap gap-2">
          <input id="q" className="input flex-1" maxLength={300} placeholder={`Can I afford a ${formatMoney(ledger.currency === 'INR' ? 80000 : 1200, ledger.currency)} trip in March?`} value={question} onChange={(e) => setQuestion(e.target.value)} />
          <button className="btn btn-primary" disabled={!canSend || busy !== null || !qTrim || !!qGuard} onClick={() => void send('ask')}>{busy === 'ask' ? 'Asking…' : 'Ask Gemini'}</button>
        </div>
        {qGuard && <div className="mt-2"><Notice tone="error">{qGuard}</Notice></div>}
        {qTrim && !qGuard && (
          <details className="mt-2 text-sm"><summary className="cursor-pointer text-muted">Exact packet for this question</summary>
            <Sizes req={ASK_REQUEST} packet={qPacket} />
            <pre className="num mt-2 max-h-48 overflow-auto rounded-lg bg-paper p-3 text-xs" tabIndex={0}>{JSON.stringify(qPacket, null, 2)}</pre>
            <FullRequest req={ASK_REQUEST} packet={qPacket} /></details>
        )}
        {answer && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 rounded-2xl bg-paper p-4">
            <p className="text-sm text-muted">You asked: {answer.q}</p>
            <p className="mt-2">{answer.r.data.answer}</p>
            <Caveats items={answer.r.data.caveats} short={qPacket.shortStatement} days={qPacket.periodDays} />
            <Meta r={answer.r} />
          </motion.div>
        )}
      </div>
    </section>
  );
}

/** Model caveats without duplicates of what the app says itself, then the code-side notes. */
const DUP = /financial advi|professional advi|not (a )?(licensed|certified)|statement (is |was )?(short|brief|only)|short statement|\b\d+[- ]days?\b|month-to-month|trend|limited (data|period|history)/i;
function Caveats({ items, short, days }: { items: string[]; short: boolean; days: number }) {
  const kept = items.filter((c) => !DUP.test(c));
  return (
    <div className="mt-2 space-y-1 text-sm text-muted">
      {kept.length > 0 && <ul className="list-disc pl-5">{kept.map((c) => <li key={c}>{c}</li>)}</ul>}
      {short && <p>Short statement ({days} days): treat this as rough guidance.</p>}
      <p className="text-xs">Not professional financial advice.</p>
    </div>
  );
}

const Meta = ({ r }: { r: RunResult<unknown> }) => (
  <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted"><RanOnBadge ranOn={r.inferenceSource} /> <span className="num">{r.latencyMs} ms · Your totals: {kb(r.dataBytes)} · Fixed instructions and answer format: {kb(r.fixedBytes)} (no data about you)</span></p>
);

function Sizes({ req, packet }: { req: CloudRequest; packet: CloudPacket }) {
  const p = requestParts(req, packet);
  return (
    <p className="num mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
      <span><span className="font-semibold text-ink">Your totals: {kb(p.dataBytes)}</span></span>
      <span>Fixed instructions and answer format: {kb(p.fixedBytes)} (no data about you)</span>
    </p>
  );
}

function FullRequest({ req, packet }: { req: CloudRequest; packet: CloudPacket }) {
  const p = requestParts(req, packet);
  const Block = ({ title, body }: { title: string; body: string }) => (
    <div className="mt-2"><p className="text-xs font-semibold text-muted">{title}</p>
      <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 text-xs" tabIndex={0}>{body}</pre></div>
  );
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-muted">Show the exact full request ({kb(p.totalBytes)} total)</summary>
      <Block title="System instruction (fixed)" body={p.system} />
      <Block title="Prompt text (fixed instructions + your totals)" body={p.prompt} />
      <Block title="Response schema (fixed)" body={JSON.stringify(JSON.parse(p.schemaJson), null, 2)} />
      <Block title="Your totals (the packet)" body={JSON.stringify(packet, null, 2)} />
    </details>
  );
}

function PlanView({ r, short, days }: { r: RunResult<Plan>; short: boolean; days: number }) {
  const p = r.data;
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <div><h3 className="display text-2xl">{p.headline}</h3><p className="mt-1 text-muted">{p.summary}</p></div>
      <ul className="grid gap-3 md:grid-cols-2">
        {p.moves.map((m) => (
          <li key={m.title} className="rounded-2xl border border-line p-4">
            <div className="flex items-baseline justify-between gap-3"><p className="font-semibold">{m.title}</p><p className="display num text-xl text-accent-dark">{money(m.monthlySaving)}<span className="text-xs text-muted">/mo</span></p></div>
            <p className="mt-1 text-sm text-muted">{m.why}</p>
          </li>
        ))}
      </ul>
      <div>
        <h4 className="font-semibold">Your 30-day plan</h4>
        <ol className="mt-2 space-y-2">{p.thirtyDayPlan.map((w) => <li key={w.week + w.action} className="flex gap-3 text-sm"><span className="w-20 shrink-0 font-semibold text-warm">{w.week}</span><span>{w.action}</span></li>)}</ol>
      </div>
      <Caveats items={p.caveats} short={short} days={days} />
      <Meta r={r} />
    </motion.div>
  );
}
