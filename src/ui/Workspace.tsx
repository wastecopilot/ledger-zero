import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ChevronDown, Eye, FileText, Lock, ShieldCheck, Sparkles, Trash2, TriangleAlert, Upload, Wrench } from 'lucide-react';
import { logTotals } from '../ai/routingLog';
import { warmUp } from '../ai/device';
import { PLAN_REQUEST } from '../ai/coach';
import { CURRENCIES, type ColumnMapping, type Currency, type DateOrder } from '../core/csv';
import { UNREADABLE_PDF } from '../core/pdf';
import { buildPacket } from '../core/packet';
import { clearCache, loadCache } from '../data/db';
import { prepareTxns } from '../core/pipeline';
import { Link, Logo, Modal, Notice, Progress } from './common';
import { DashboardView, shortDate } from './DashboardView';
import { kb, money2 } from './format';
import { PasswordModal } from './PasswordModal';
import { RequestView } from './RequestView';
import { clearUiStore, useUiStore } from './store';
import { clearSessionData } from './sessionData';
import { useLog } from './useLog';
import { hasHandoff, takeHandoff } from './handoff';
import type { DeviceState } from './useDevice';
import type { Ledger } from './useLedger';

export function Workspace({ ledger, device, aiConfigured }: { ledger: Ledger; device: DeviceState; aiConfigured: boolean }) {
  const [sharedOpen, setSharedOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [basicReason, setBasicReason] = useState<string | null>(null);

  // Consume a file or sample handed over from the landing page (once; never stored).
  const [handing, setHanding] = useState(hasHandoff);
  useEffect(() => {
    const h = takeHandoff();
    if (!h) return;
    const done = () => setHanding(false);
    if (h.kind === 'file') void ledger.loadFile(h.file).finally(done);
    else void fetch('/sample-statement.csv').then((r) => r.text()).then((t) => ledger.loadText('sample-statement.csv', t)).finally(done);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The "Analyze" click is the user gesture that may start the one-time private AI download. */
  async function analyze() {
    const st = device.info?.status;
    if (!aiConfigured || !st || st === 'unsupported') {
      setBasicReason(!aiConfigured ? "Private AI isn't switched on for this copy yet, so we used basic mode." : 'Private AI needs Chrome on a desktop computer, so we used basic mode.');
      return ledger.startSort(false);
    }
    if (st === 'ready') { setBasicReason(null); return ledger.startSort(true, warmUp); }
    setDownloading(true);
    const ready = await device.prepare();
    setDownloading(false);
    setBasicReason(ready ? null : "The private AI couldn't finish setting up, so we used basic mode.");
    return ledger.startSort(ready, ready ? warmUp : undefined);
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/90 backdrop-blur">
        <div className="wrap flex h-16 items-center justify-between gap-3">
          <Logo />
          <div className="flex items-center gap-4">
            <Link to="/under-the-hood" className="hidden items-center gap-1.5 text-sm font-medium text-muted hover:text-ink sm:flex"><Wrench size={15} aria-hidden />Under the hood</Link>
            <PrivacyChip ledger={ledger} onShowShared={() => setSharedOpen(true)} />
          </div>
        </div>
      </header>

      <main id="main" className="wrap py-10">
        {!aiConfigured && ledger.stage !== 'dashboard' && <div className="mb-6"><Notice tone="info" title="Basic mode on this copy">Private AI and savings plans aren't switched on here yet. Sorting with built-in rules and all charts still work. Setup steps are in SETUP.md.</Notice></div>}
        {aiConfigured && device.info?.status === 'unsupported' && ledger.stage !== 'dashboard' && <div className="mb-6"><Notice tone="info" title="Private AI needs Chrome on a desktop computer">You can still analyse your statement in basic mode. Nothing is uploaded either way.</Notice></div>}
        {basicReason && ledger.stage === 'dashboard' && <div className="mb-6"><Notice tone="info">{basicReason}</Notice></div>}
        <AnimatePresence mode="wait">
          <motion.div key={ledger.stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            {ledger.stage === 'landing' && (handing ? (
              <div className="mx-auto max-w-xl py-16 text-center" aria-live="polite"><p className="display text-2xl">Opening your statement…</p><p className="mt-2 text-sm text-muted">Reading it in this tab. Nothing is uploaded.</p><div className="skeleton mx-auto mt-6 h-3 w-2/3" /></div>
            ) : <UploadStep ledger={ledger} />)}
            {ledger.stage === 'mapping' && <MappingStep ledger={ledger} />}
            {ledger.stage === 'review' && <ReviewStep ledger={ledger} device={device} aiConfigured={aiConfigured} onAnalyze={() => void analyze()} onBasic={() => { setBasicReason(null); void ledger.startSort(false); }} onDirect={() => { setBasicReason(null); void ledger.startSort(true); }} />}
            {ledger.stage === 'sorting' && <AnalyzingStep ledger={ledger} />}
            {ledger.stage === 'dashboard' && <DashboardView ledger={ledger} aiConfigured={aiConfigured} onShowShared={() => setSharedOpen(true)} />}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="wrap pb-10 text-center text-xs text-muted">Not financial advice · <Link to="/" className="hover:text-ink">About Ledger Zero</Link> · <Link to="/under-the-hood" className="hover:text-ink">Under the hood</Link></footer>

      {ledger.passwordPrompt && <PasswordModal wrong={ledger.passwordPrompt.wrong} busy={ledger.busy} onSubmit={(pw) => void ledger.tryPdf(pw)} onCancel={ledger.cancelPassword} />}
      {downloading && (
        <Modal title="Setting up private AI" onClose={() => {}}>
          <p className="text-muted">This is a one-time download of the AI that runs inside Chrome on your laptop, so your statement never has to leave. It can take a few minutes; we'll continue automatically.</p>
          <div className="mt-5"><Progress value={(device.progress ?? 0) * 100} label="Private AI download" /></div>
          <p className="num mt-2 text-sm text-muted">{Math.round((device.progress ?? 0) * 100)}%</p>
        </Modal>
      )}
      {sharedOpen && <SharedModal ledger={ledger} onClose={() => setSharedOpen(false)} />}
    </div>
  );
}

// ---------------- privacy chip + popover ----------------
function PrivacyChip({ ledger, onShowShared }: { ledger: Ledger; onShowShared: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [forgotToast, setForgotToast] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const t = logTotals(useLog());
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const rows: [string, string, boolean?][] = [
    ['Transactions in your file', String(ledger.stats?.total ?? ledger.raw.length)],
    ['Analysed on this laptop', String(ledger.stats?.total ?? 0)],
    ['Transactions uploaded', '0', true],
    ['Your totals sent to the cloud', kb(t.dataToCloud)],
    ['Plan requests', String(t.cloudCalls)],
  ];
  async function forget() {
    await clearCache(); clearUiStore(); ledger.reset(); clearSessionData(); setConfirm(false); setOpen(false);
    setForgotToast(true); setTimeout(() => setForgotToast(false), 4000);
  }
  return (
    <div ref={ref} className="relative">
      <button className="chip border-accent/30 bg-accent-soft text-accent-dark" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <ShieldCheck size={15} aria-hidden /> Private · nothing uploaded <ChevronDown size={14} aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="dialog" aria-label="Your privacy"
            className="card absolute right-0 top-full z-50 mt-2 w-80 p-5 shadow-xl">
            <p className="font-semibold">Your privacy, live</p>
            <dl className="mt-3 space-y-2 text-sm">
              {rows.map(([k, v, good]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className={`num font-semibold ${good ? 'text-accent-dark' : ''}`}>{v}</dd></div>)}
            </dl>
            <div className="mt-4 space-y-2">
              <button className="btn btn-ghost btn-sm w-full" onClick={() => { setOpen(false); onShowShared(); }}><Eye size={15} /> See exactly what was shared</button>
              <button className="btn btn-ghost btn-sm w-full text-danger" onClick={() => { setOpen(false); setConfirm(true); }}><Trash2 size={15} /> Forget everything on this laptop</button>
            </div>
            <Link to="/under-the-hood" className="mt-3 block text-center text-xs text-muted hover:text-ink">Under the hood</Link>
          </motion.div>
        )}
      </AnimatePresence>
      {forgotToast && createPortal(
        <div role="status" className="fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-2xl bg-ink px-5 py-3 text-sm text-white shadow-xl">
          <CheckCircle2 size={17} className="text-accent-soft" aria-hidden /> Done. Nothing from your statement is left on this laptop.
        </div>, document.body)}
      {confirm && (
        <Modal title="Forget everything?" onClose={() => setConfirm(false)}>
          <p className="text-muted">This closes the loaded statement and erases the categories remembered on this laptop, including your corrections. It can't be undone.</p>
          <div className="mt-5 flex justify-end gap-2"><button className="btn btn-ghost" autoFocus onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn-primary bg-danger hover:bg-danger" onClick={() => void forget()}><Trash2 size={15} /> Forget everything</button></div>
        </Modal>
      )}
    </div>
  );
}

function SharedModal({ ledger, onClose }: { ledger: Ledger; onClose: () => void }) {
  const { shared } = useUiStore();
  const preview = useMemo(() => (ledger.stage === 'dashboard' ? buildPacket(ledger.summary, { monthlySavingsTarget: null, purchase: null }, ledger.currency) : null), [ledger.stage, ledger.summary, ledger.currency]);
  return (
    <Modal title="What was shared" onClose={onClose} wide>
      {shared ? (
        <>
          <p className="mb-4 text-sm text-muted">Your latest {shared.kind} request, sent {new Date(shared.when).toLocaleTimeString()}. This is everything that left this browser for it.</p>
          <RequestView req={shared.req} packet={shared.packet} />
        </>
      ) : preview ? (
        <>
          <Notice tone="good" title="Nothing has been shared yet">Here is exactly what a savings plan request would contain if you click "Get my savings plan".</Notice>
          <div className="mt-4"><RequestView req={PLAN_REQUEST} packet={preview} /></div>
        </>
      ) : <Notice tone="good" title="Nothing has been shared">Load a statement to see what a savings plan request would contain.</Notice>}
    </Modal>
  );
}

// ---------------- steps ----------------
function UploadStep({ ledger }: { ledger: Ledger }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const read = (f?: File) => { if (f) void ledger.loadFile(f); };
  async function sample() { const res = await fetch('/sample-statement.csv'); ledger.loadText('sample-statement.csv', await res.text()); }
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="display text-center text-4xl">Let's look at your statement</h1>
      <p className="mt-2 text-center text-muted">It stays in this browser tab. Nothing is uploaded.</p>
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files[0]); }}
        className={`mt-8 rounded-3xl border-2 border-dashed px-8 py-14 text-center transition-colors ${over ? 'border-accent bg-accent-soft' : 'border-line bg-white'}`}>
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-dark" aria-hidden><Upload size={26} /></span>
        <p className="display mt-4 text-2xl">Drop your bank statement here</p>
        <p className="mt-1 text-sm text-muted">CSV or PDF, including password-protected PDFs</p>
        <input ref={input} type="file" accept=".csv,.pdf,text/csv,application/pdf" className="sr-only" aria-label="Choose a bank statement" onChange={(e) => read(e.target.files?.[0])} />
        <button className="btn btn-primary mt-6 px-6" onClick={() => input.current?.click()}><FileText size={17} /> Choose a file</button>
        <p className="mt-4 text-sm"><button className="link font-medium" onClick={() => void sample()}>Try a sample file</button> <span className="text-muted">(made-up transactions)</span></p>
      </div>
      {ledger.busy && !ledger.passwordPrompt && <div className="mt-6 space-y-2" aria-live="polite"><p className="text-center text-sm text-muted">Opening your PDF…</p><div className="skeleton h-3" /></div>}
      {ledger.error && <div className="mt-6"><Notice tone="error">{ledger.error}</Notice>
        {ledger.error === UNREADABLE_PDF && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm" onClick={() => void sample()}>Try a sample file</button>
            <button className="btn btn-ghost btn-sm" onClick={() => input.current?.click()}>Choose another file</button>
          </div>
        )}</div>}
      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted"><Lock size={13} aria-hidden /> Scanned PDFs and Excel files aren't supported yet. Most banks offer a CSV download.</p>
    </div>
  );
}

function MappingStep({ ledger }: { ledger: Ledger }) {
  const headers = ledger.parse?.headers ?? [];
  const [m, setM] = useState({ date: '', description: '', amount: '', debit: '', credit: '' });
  const ok = m.date && m.description && (m.amount || m.debit || m.credit);
  const Sel = ({ k, label, optional }: { k: keyof typeof m; label: string; optional?: boolean }) => (
    <label className="block"><span className="label">{label}</span>
      <select className="input" value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })}>
        <option value="">{optional ? '(none)' : 'Choose a column'}</option>{headers.map((h) => <option key={h}>{h}</option>)}</select></label>
  );
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="display text-3xl">Which columns are which?</h1>
      <p className="mt-2 text-muted">We couldn't tell automatically. Point us to the right columns in {ledger.fileName}.</p>
      <div className="card mt-6 grid gap-4 p-6 md:grid-cols-2">
        <Sel k="date" label="Date" /><Sel k="description" label="Description" />
        <Sel k="amount" label="Amount (one column)" optional /><span />
        <Sel k="debit" label="Money out" optional /><Sel k="credit" label="Money in" optional />
      </div>
      <div className="mt-6 flex gap-3">
        <button className="btn btn-primary" disabled={!ok} onClick={() => ledger.applyMapping({ date: m.date, description: m.description, amount: m.amount || undefined, debit: m.debit || undefined, credit: m.credit || undefined } as ColumnMapping)}>Continue</button>
        <button className="btn btn-ghost" onClick={ledger.reset}>Choose another file</button>
      </div>
    </div>
  );
}

const Check = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <li className="flex items-start gap-2.5 text-sm">{ok ? <CheckCircle2 size={18} className="mt-px shrink-0 text-accent" aria-hidden /> : <TriangleAlert size={18} className="mt-px shrink-0 text-warm" aria-hidden />}<span>{children}</span></li>
);

function ReviewStep({ ledger, device, aiConfigured, onAnalyze, onBasic, onDirect }: {
  ledger: Ledger; device: DeviceState; aiConfigured: boolean; onAnalyze: () => void; onBasic: () => void; onDirect: () => void;
}) {
  const { parse, pdf, raw, flipped } = ledger;
  const dates = raw.map((r) => r.date).sort();
  const multiYear = dates.length > 0 && dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4);
  const b = pdf?.checks.balance, s = pdf?.checks.summary;
  // Run the rules (and this laptop's remembered categories) before any click, to show what still needs AI.
  const [need, setNeed] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void loadCache().then((cache) => { if (live) setNeed(prepareTxns(raw).filter((t) => t.source === 'default' && !cache.has(t.merchant)).length); });
    return () => { live = false; };
  }, [raw]);
  const st = device.info?.status;
  const canAI = aiConfigured && !!st && st !== 'unsupported';
  // Warm the model in the background only when it is already downloaded (never starts a download).
  useEffect(() => { if (aiConfigured && st === 'ready') void warmUp(); }, [aiConfigured, st]);
  const why = !aiConfigured ? "Private AI isn't switched on for this copy of Ledger Zero." : "Private AI needs Chrome on a desktop computer.";
  return (
    <div className="mx-auto max-w-2xl">
      <div className="card p-8">
        <p className="eyebrow">{ledger.fileName}</p>
        <h1 className="display mt-2 text-3xl leading-tight">We found {raw.length} transactions from {dates[0] ? shortDate(dates[0], multiYear) : '?'} to {dates.length ? shortDate(dates[dates.length - 1], multiYear) : '?'}</h1>
        <ul className="mt-5 space-y-2.5">
          {pdf ? (
            <>
              {pdf.warning && <li><Notice tone="warn">{pdf.warning}</Notice></li>}
              {b && <Check ok={b.ok === b.checked}>{b.ok === b.checked ? `Every row adds up with the running balance (${b.ok} of ${b.checked}).` : `${b.ok} of ${b.checked} rows add up with the running balance. ${b.firstMismatch ?? ''}`}</Check>}
              {s?.found && <Check ok={s.matches}>{s.matches ? 'Totals match your statement.' : `Totals don't fully match your statement: ${s.problems.join('; ')}.`}</Check>}
            </>
          ) : (
            <Check ok={!parse?.skipped}>{parse?.skipped ? `${parse.skipped} rows couldn't be read and were skipped.` : 'Every row was read.'}</Check>
          )}
          <Check ok>Read in this browser tab. Nothing uploaded.</Check>
        </ul>

        {parse?.mostlyPositive && !pdf && (
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl bg-warm-soft p-4 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#0f6b5c]" checked={flipped} onChange={(e) => ledger.setFlipped(e.target.checked)} />
            <span><span className="font-semibold">Treat positive amounts as spending.</span> Most amounts in this file are positive, which usually means your bank lists spending that way.</span>
          </label>
        )}
        {parse?.dateAmbiguous && !pdf && (
          <div className="mt-5 rounded-2xl bg-warm-soft p-4 text-sm">
            <label className="font-semibold" htmlFor="dord1">Are dates written day first or month first?</label>
            <select id="dord1" className="input mt-2" value={parse.dateOrder} onChange={(e) => ledger.setDateOrder(e.target.value as DateOrder)}>
              <option value="MDY">Month first (03/07 = March 7)</option><option value="DMY">Day first (03/07 = 3 July)</option></select>
          </div>
        )}

        <details className="mt-5 rounded-2xl border border-line">
          <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-sm font-semibold">Details<ChevronDown size={16} className="text-muted" aria-hidden /></summary>
          <div className="space-y-4 border-t border-line p-4 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block"><span className="label">Currency</span>
                <select className="input" value={ledger.currency} onChange={(e) => ledger.setCurrency(e.target.value as Currency)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              {!pdf && parse && !parse.dateAmbiguous && (
                <label className="block"><span className="label">Date order</span>
                  <select className="input" value={parse.dateOrder} onChange={(e) => ledger.setDateOrder(e.target.value as DateOrder)}><option value="MDY">Month first</option><option value="DMY">Day first</option></select></label>
              )}
            </div>
            <p className="text-muted">File type: {pdf ? 'PDF statement' : 'CSV statement'}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs"><caption className="sr-only">First rows of your file</caption>
                <thead className="text-muted"><tr><th className="py-1">Date</th><th>Description</th><th className="text-right">Amount</th></tr></thead>
                <tbody>{raw.slice(0, 6).map((r) => <tr key={r.id} className="border-t border-line"><td className="num py-1.5 pr-2">{r.date}</td><td className="max-w-xs truncate pr-2">{r.description}</td><td className="num text-right">{money2(r.amount)}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        </details>

        {ledger.error && <div className="mt-5"><Notice tone="error">{ledger.error}</Notice></div>}
        <div className="mt-7 rounded-2xl bg-paper p-5" aria-live="polite">
          {need === null ? <div className="skeleton h-5 w-2/3" aria-label="Checking which rows are recognised" /> : (
            <p className="flex items-center gap-2 font-semibold"><Sparkles size={17} className="text-accent" aria-hidden />
              {need === 0 ? `All ${raw.length} recognised, no AI needed` : `${raw.length - need} of ${raw.length} recognised instantly. ${need} need${need === 1 ? 's' : ''} private AI.`}</p>
          )}
          {need !== null && need > 0 && !canAI && <p className="mt-1 text-sm text-muted">{why} In basic mode the {need} stay as Other, and you can change them yourself.</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            {need === null ? <button className="btn btn-primary px-6 py-3 text-base" disabled>Checking…</button>
              : need === 0 ? <button className="btn btn-primary px-6 py-3 text-base" onClick={onDirect}>Open my dashboard</button>
              : !canAI ? <button className="btn btn-primary px-6 py-3 text-base" onClick={onBasic}>Open dashboard (basic mode)</button>
              : <>
                  <button className="btn btn-primary px-6 py-3 text-base" onClick={onAnalyze}><Sparkles size={18} /> Sort the {need} with private AI</button>
                  <span className="text-sm text-muted"><button className="underline underline-offset-2 hover:text-ink" onClick={onBasic}>Skip AI, use basic mode</button> (leaves the {need} as Other)</span>
                </>}
            <button className="ml-auto text-sm text-muted hover:text-ink" onClick={ledger.reset}>Choose another file</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnalyzingStep({ ledger }: { ledger: Ledger }) {
  const p = ledger.progress;
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [lastMove, setLastMove] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { setLastMove(Date.now()); }, [p?.done]);
  const elapsed = Math.max(0, Math.round((now - start) / 1000));
  const waking = ledger.usedAI && (!p || p.done === 0);
  const stalled = ledger.usedAI && now - lastMove > 45_000;
  const pctv = !ledger.usedAI ? 100 : p && p.total ? Math.max(3, (p.done / p.total) * 100) : 3;
  return (
    <div className="mx-auto max-w-xl py-10 text-center" aria-live="polite">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-dark" aria-hidden><Sparkles size={26} className="animate-pulse" /></span>
      <h1 className="display mt-5 text-3xl">Sorting your transactions privately on this laptop…</h1>
      <p className="mt-2 text-muted">
        {!ledger.usedAI ? 'Applying built-in rules…' : waking ? 'Waking up the private AI (the first time can take a minute)' : `Sorting ${p!.done} of ${p!.total} shops`}
        {ledger.usedAI && <span className="num"> · {elapsed}s</span>}
      </p>
      <div className="mt-6"><Progress value={pctv} label="Sorting progress" /></div>
      {stalled && (
        <div className="mt-6 rounded-2xl border border-warm/30 bg-warm-soft p-4 text-left text-sm text-warm" role="alert">
          <p className="font-semibold">This is taking longer than usual</p>
          <p className="mt-0.5 opacity-90">Nothing is sent anywhere while you wait.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => setLastMove(Date.now())}>Keep waiting</button>
            <button className="btn btn-primary btn-sm" onClick={ledger.skipRest}>Skip, leave the rest as Other</button>
          </div>
        </div>
      )}
      <div className="mt-10 grid grid-cols-3 gap-3" aria-hidden><div className="skeleton h-20" /><div className="skeleton h-20" /><div className="skeleton h-20" /></div>
    </div>
  );
}
