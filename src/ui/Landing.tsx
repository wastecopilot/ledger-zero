import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { Ledger } from './useLedger';
import type { DeviceState } from './useDevice';
import { DevicePanel, Notice } from './common';
import { money2 } from './format';
import type { ColumnMapping } from '../core/csv';

const STEPS = [
  ['Drop a statement', 'Load a bank CSV. It is read right here in your browser tab and is never uploaded.'],
  ['Your laptop sorts it', "Chrome's built-in Gemini Nano, reached through Firebase AI Logic, sorts every transaction and spots recurring charges."],
  ['Get a plan from anonymous totals', 'Only category totals, like "Dining: $412 a month", can go to Gemini for a savings plan, and only when you click send.'],
];

export function Landing({ ledger, device, aiConfigured }: { ledger: Ledger; device: DeviceState; aiConfigured: boolean }) {
  const { stage, error } = ledger;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const readFile = (f: File | undefined) => {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => ledger.loadText(f.name, String(r.result ?? ''));
    r.readAsText(f);
  };
  async function useSample() {
    setLoadingSample(true);
    try { const res = await fetch('/sample-statement.csv'); ledger.loadText('sample-statement.csv', await res.text()); } finally { setLoadingSample(false); }
  }

  if (stage === 'mapping') return <Mapping ledger={ledger} />;
  if (stage === 'review') return <Review ledger={ledger} device={device} aiConfigured={aiConfigured} />;

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <h1 className="display text-5xl leading-tight md:text-6xl">An AI money coach that<br />never sees your transactions.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">Your laptop does the sorting. The cloud only ever gets anonymous category totals.</p>
      </motion.div>

      <ol className="mt-10 grid gap-4 md:grid-cols-3" aria-label="How it works">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="card p-5">
            <span className="display num flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-lg text-accent-dark" aria-hidden>{i + 1}</span>
            <h2 className="mt-3 font-semibold">{t}</h2>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </li>
        ))}
      </ol>

      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); readFile(e.dataTransfer.files[0]); }}
        className={`mt-8 rounded-3xl border-2 border-dashed p-10 text-center transition-colors ${over ? 'border-accent bg-accent-soft' : 'border-line bg-card'}`}
      >
        <p className="display text-2xl">Drop your bank statement CSV here</p>
        <p className="mt-1 text-sm text-muted">Stays in this tab. Nothing is uploaded.</p>
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Choose a CSV file" onChange={(e) => readFile(e.target.files?.[0])} />
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button className="btn btn-primary" onClick={() => input.current?.click()}>Choose a file</button>
          <button className="btn btn-ghost" disabled={loadingSample} onClick={() => void useSample()}>Use a sample statement file</button>
        </div>
        <p className="mt-3 text-xs text-muted">The sample is a synthetic, fictional CSV. It is processed for real, exactly like your own file.</p>
      </div>
      {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
    </div>
  );
}

function Mapping({ ledger }: { ledger: Ledger }) {
  const headers = ledger.parse?.headers ?? [];
  const [m, setM] = useState<{ date: string; description: string; amount: string; debit: string; credit: string }>({ date: '', description: '', amount: '', debit: '', credit: '' });
  const set = (k: keyof typeof m) => (e: React.ChangeEvent<HTMLSelectElement>) => setM({ ...m, [k]: e.target.value });
  const ok = m.date && m.description && (m.amount || m.debit || m.credit);
  const Sel = ({ k, label, optional }: { k: keyof typeof m; label: string; optional?: boolean }) => (
    <div><label className="label" htmlFor={`map-${k}`}>{label}</label>
      <select id={`map-${k}`} className="input" value={m[k]} onChange={set(k)}>
        <option value="">{optional ? '(none)' : 'Choose a column'}</option>{headers.map((h) => <option key={h}>{h}</option>)}
      </select></div>
  );
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="display text-3xl">Which columns are which?</h1>
      <p className="mt-2 text-muted">I could not tell automatically. Pick the columns from {ledger.fileName}.</p>
      <div className="card mt-6 grid gap-4 p-6 md:grid-cols-2">
        <Sel k="date" label="Date" /><Sel k="description" label="Description" />
        <Sel k="amount" label="Amount (one column)" optional /><span />
        <Sel k="debit" label="Debit / withdrawal" optional /><Sel k="credit" label="Credit / deposit" optional />
      </div>
      <div className="mt-6 flex gap-3">
        <button className="btn btn-primary" disabled={!ok} onClick={() => ledger.applyMapping({ date: m.date, description: m.description, amount: m.amount || undefined, debit: m.debit || undefined, credit: m.credit || undefined } as ColumnMapping)}>Continue</button>
        <button className="btn btn-ghost" onClick={ledger.reset}>Cancel</button>
      </div>
    </div>
  );
}

function Review({ ledger, device, aiConfigured }: { ledger: Ledger; device: DeviceState; aiConfigured: boolean }) {
  const { parse, raw, flipped, error } = ledger;
  const status = device.info?.status;
  const dates = raw.map((r) => r.date).sort();
  const canAI = aiConfigured && status === 'ready';
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-6 py-12">
      <h1 className="display text-3xl">Ready to sort {raw.length} transactions</h1>
      <p className="text-muted">{ledger.fileName} · {dates[0]} to {dates[dates.length - 1]}{parse && parse.skipped > 0 ? ` · ${parse.skipped} unreadable rows skipped` : ''}</p>

      {parse?.mostlyPositive && (
        <label className="card flex cursor-pointer items-start gap-3 p-4">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-[#0f6b5c]" checked={flipped} onChange={(e) => ledger.setFlipped(e.target.checked)} />
          <span><span className="font-semibold">Flip signs.</span> <span className="text-sm text-muted">Most amounts in this file are positive, so spending is probably listed as positive numbers. Keep this on to treat them as spending.</span></span>
        </label>
      )}

      <div className="card overflow-x-auto p-4">
        <table className="w-full text-left text-sm"><caption className="sr-only">First rows of your file</caption>
          <thead className="text-xs uppercase text-muted"><tr><th className="py-1">Date</th><th>Description</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{raw.slice(0, 5).map((r) => <tr key={r.id} className="border-t border-line"><td className="num py-1.5">{r.date}</td><td>{r.description}</td><td className="num text-right">{money2(r.amount)}</td></tr>)}</tbody>
        </table>
      </div>

      <div className="card space-y-3 p-5">
        <h2 className="font-semibold">On-device AI</h2>
        {status === 'unsupported' || !aiConfigured ? (
          <Notice tone="warn" title="Rules-only sorting">
            {aiConfigured ? 'On-device AI is not available in this browser, ' : 'AI is not configured, '}so obvious merchants are sorted by rules and the rest stay "Other". You can still fix any row by hand. Still nothing is uploaded.
          </Notice>
        ) : (
          <DevicePanel device={device} aiConfigured={aiConfigured} />
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={!canAI} onClick={() => void ledger.startSort(true)}>Sort on this laptop</button>
        <button className="btn btn-ghost" onClick={() => void ledger.startSort(false)}>Sort with rules only</button>
        <button className="btn btn-ghost" onClick={ledger.reset}>Choose another file</button>
      </div>
    </div>
  );
}

export function Sorting({ ledger }: { ledger: Ledger }) {
  const p = ledger.progress;
  const pct = p && p.total ? Math.round((p.done / p.total) * 100) : ledger.usedAI ? 0 : 100;
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center" aria-live="polite">
      <h1 className="display text-3xl">Sorting on your laptop…</h1>
      <p className="mt-2 text-muted">{ledger.usedAI ? (p ? `Merchants the rules could not place: ${p.done} of ${p.total}` : 'Applying rules and the local cache…') : 'Applying rules…'}</p>
      <div role="progressbar" aria-label="Sorting progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-6 h-3 overflow-hidden rounded-full bg-line">
        <motion.div className="h-full bg-accent" animate={{ width: `${pct}%` }} />
      </div>
      <p className="mt-4 text-sm text-muted">Nothing is leaving this tab.</p>
    </div>
  );
}
