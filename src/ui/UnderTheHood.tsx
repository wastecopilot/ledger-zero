import { useMemo, useState } from 'react';
import routingSvg from '../assets/hybrid-routing.svg?raw';
import { ArrowLeft, FlaskConical, Inbox } from 'lucide-react';
import { classifyMerchants } from '../ai/categorize';
import { PLAN_REQUEST } from '../ai/coach';
import { configStatus } from '../ai/env';
import { friendlyError } from '../ai/errors';
import { checkAppCheck, DEFAULT_CLOUD_MODEL } from '../ai/firebase';
import { getRuntimeConfig } from '../ai/remoteConfig';
import { logTotals } from '../ai/routingLog';
import { buildPacket } from '../core/packet';
import { loadSelfTest, saveSelfTest, SELF_TEST, type SelfTestResult, type SelfTestRow } from '../data/selftest';
import { DevicePanel, Link, Logo, Notice, Progress, RanOnBadge, SiteFooter } from './common';
import { kb } from './format';
import { RequestView } from './RequestView';
import { useUiStore } from './store';
import { useSessionData } from './sessionData';
import type { DeviceState } from './useDevice';
import type { Ledger } from './useLedger';

export function UnderTheHood({ ledger, device, aiConfigured }: { ledger: Ledger; device: DeviceState; aiConfigured: boolean }) {
  const { log, stats: savedStats } = useSessionData();
  const t = logTotals(log);
  const { shared, techError } = useUiStore();
  const cfg = configStatus();
  const preview = useMemo(() => (ledger.stage === 'dashboard' ? buildPacket(ledger.summary, { monthlySavingsTarget: null, purchase: null }, ledger.currency) : null), [ledger.stage, ledger.summary, ledger.currency]);
  const st = ledger.stats ?? savedStats;
  const empty = log.length === 0 && !st && !shared;
  const counters: [string, string][] = [
    ['Transactions in file', String(st?.total ?? ledger.raw.length)],
    ['Sorted by rules', String(st?.rules ?? 0)],
    ['Sorted by on-device AI (this run)', String(st?.ai ?? 0)],
    ['Remembered from earlier runs', String(st?.cache ?? 0)],
    ['Corrected by you', String(st?.user ?? 0)],
    ['Transactions uploaded', '0'],
    ['On-device calls', String(t.deviceCalls)],
    ['Cloud calls', String(t.cloudCalls)],
    ['Your data sent to cloud', kb(t.dataToCloud)],
    ['Total request bytes to cloud', kb(t.bytesToCloud)],
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/90 backdrop-blur">
        <div className="wrap flex h-16 items-center justify-between"><Logo /><Link to="/app" className="btn btn-ghost btn-sm"><ArrowLeft size={15} /> Back to the app</Link></div>
      </header>
      <main id="main" className="wrap space-y-8 py-12">
        <div className="max-w-3xl">
          <p className="eyebrow">Under the hood</p>
          <h1 className="display mt-2 text-5xl">How Ledger Zero keeps your data on your laptop</h1>
          <p className="mt-4 text-xl">This page shows, step by step, what ran on your laptop and what went to the cloud.</p>
          <p className="mt-4 text-lg text-muted">Hybrid inference with Firebase AI Logic: Gemini Nano runs inside Chrome for everything that touches transactions (<code>InferenceMode.ONLY_ON_DEVICE</code>), and Gemini in the cloud (<code>ONLY_IN_CLOUD</code>) only ever receives a guard-validated packet of anonymous category totals, after an explicit click.</p>
        </div>

        <section className="card p-6" aria-labelledby="diag-h"><h2 id="diag-h" className="text-xl font-semibold">How hybrid routing works</h2>
          <div className="mt-4 overflow-x-auto" tabIndex={0} aria-label="Diagram, scroll sideways on small screens">
            <div className="min-w-[700px] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: routingSvg }} />
          </div>
          <p className="mt-3 text-sm text-muted">Solid arrows stay on your laptop. The dotted path is the only thing that leaves, only after you click, and it carries category totals only.</p></section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card p-6" aria-labelledby="pc-h">
            <h2 id="pc-h" className="text-xl font-semibold">Privacy counters</h2>
            {empty ? <EmptyState /> : <dl className="mt-4 grid grid-cols-2 gap-3">
              {counters.map(([k, v]) => <div key={k} className="rounded-xl bg-paper p-3"><dt className="text-xs text-muted">{k}</dt><dd className="display num text-2xl">{v}</dd></div>)}
            </dl>}
          </section>
          <section className="card space-y-5 p-6" aria-labelledby="cfg-h">
            <h2 id="cfg-h" className="text-xl font-semibold">Device and configuration</h2>
            <DevicePanel device={device} aiConfigured={aiConfigured} />
            <dl className="space-y-2 border-t border-line pt-4 text-sm">
              <Row k="Firebase config" v={cfg.missing.length ? `Missing: ${cfg.missing.join(', ')}` : 'All 6 values present'} ok={!cfg.missing.length} />
              <Row k="App Check" v={{ debug: 'Debug provider (development build)', 'recaptcha-enterprise': 'reCAPTCHA Enterprise', 'recaptcha-v3': 'reCAPTCHA v3', missing: 'Not configured: cloud coach disabled on this deployment' }[cfg.appCheck]} ok={cfg.appCheck !== 'missing'} />
              <Row k="Cloud model" v={getRuntimeConfig().cloud_model} ok />
              <div><details className="text-sm"><summary className="cursor-pointer text-muted">Details</summary>
                <p className="mt-1 text-muted">In-code default: {DEFAULT_CLOUD_MODEL}. Overridable with the Remote Config key cloud_model; cloud_enabled is the kill switch. Remote Config fetch failures fall back to the defaults.</p></details></div>
              <Row k="Cloud kill switch" v={getRuntimeConfig().cloud_enabled ? 'Cloud enabled' : 'Cloud disabled by Remote Config'} ok={getRuntimeConfig().cloud_enabled} />
            </dl>
            <AppCheckProbe />
            {!cfg.ok && <Notice tone="warn" title="Firebase keys missing, see SETUP.md">AI actions are disabled; rules-based sorting and local analytics still work.</Notice>}
            {techError && <Notice tone="error" title="Last cloud error (technical)">{techError}</Notice>}
          </section>
        </div>

        <section className="card p-6" aria-labelledby="log-h">
          <h2 id="log-h" className="text-xl font-semibold">Routing log</h2>
          <p className="mt-1 text-sm text-muted">Every AI call, with <code>result.response.inferenceSource</code>, latency and bytes that left the browser. Each on-device batch is one row; merchants remembered from earlier runs need no call. On-device calls and the counters above come from this same log and the sort results.</p>
          {log.length === 0 ? <EmptyState /> : (
            <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Routing log</caption>
              <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Time</th><th>Step</th><th>Ran on</th><th className="text-right">Latency</th><th className="text-right">Your data</th><th className="text-right">Fixed text</th></tr></thead>
              <tbody>{[...log].reverse().map((e, i) => (
                <tr key={e.time + '-' + i} className="border-t border-line"><td className="num py-2">{new Date(e.time).toLocaleTimeString()}</td><td>{e.step}</td><td><RanOnBadge ranOn={e.ranOn} /></td>
                  <td className="num text-right">{e.latencyMs} ms</td><td className="num text-right">{kb(e.dataBytes)}</td><td className="num text-right">{kb(e.bytesOut - e.dataBytes)}</td></tr>
              ))}</tbody></table></div>
          )}
        </section>

        <section className="card p-6" aria-labelledby="req-h">
          <h2 id="req-h" className="text-xl font-semibold">Exact request viewer</h2>
          <p className="mt-1 mb-4 text-sm text-muted">{shared ? `Last request sent (${shared.kind}, ${new Date(shared.when).toLocaleTimeString()}).` : preview ? 'Nothing sent yet. This is what a savings plan request would contain for the loaded statement.' : 'Load a statement in the app to see the packet.'}</p>
          {shared ? <RequestView req={shared.req} packet={shared.packet} /> : preview ? <RequestView req={PLAN_REQUEST} packet={preview} /> : <EmptyState />}
        </section>

        <SelfTestLab device={device} aiConfigured={aiConfigured} />
      </main>
      <SiteFooter />
    </div>
  );
}

/** Requests an App Check token and shows PASS/FAIL with the SDK code and HTTP status. Never shows the token; no AI call. */
function AppCheckProbe() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Awaited<ReturnType<typeof checkAppCheck>> | null>(null);
  async function run() { setBusy(true); try { setRes(await checkAppCheck()); } finally { setBusy(false); } }
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 text-sm">
      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run()}>{busy ? 'Checking…' : 'Check App Check'}</button>
      {res && (
        <span role="status" className={`font-semibold ${res.ok ? 'text-accent-dark' : 'text-danger'}`}>
          {res.ok ? 'PASS: App Check token received' : `FAIL${res.code ? `: ${res.code}` : ''}${res.httpStatus ? ` (HTTP ${res.httpStatus})` : ''}`}
        </span>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mt-4 flex flex-col items-center rounded-2xl bg-paper px-6 py-8 text-center">
      <Inbox size={26} className="text-muted" aria-hidden />
      <p className="mt-3 max-w-md text-muted">Nothing to show yet. Analyze a statement in the app, then come back to see what ran where.</p>
      <Link to="/app" className="btn btn-primary btn-sm mt-4">Open the app</Link>
    </div>
  );
}

const Row = ({ k, v, ok }: { k: string; v: string; ok: boolean }) => (
  <div className="flex flex-wrap justify-between gap-2"><dt className="text-muted">{k}</dt><dd className={`font-medium ${ok ? '' : 'text-warm'}`}>{v}</dd></div>
);

function SelfTestLab({ device, aiConfigured }: { device: DeviceState; aiConfigured: boolean }) {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<SelfTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = result ?? loadSelfTest();

  async function run() {
    setRunning(true); setError(null); setResult(null);
    const merchants = SELF_TEST.map(([m]) => m);
    const ms = new Map<string, number>();
    const t0 = performance.now();
    try {
      // No rules pre-pass: every merchant goes to the on-device model.
      const { result: got, fatal, failed } = await classifyMerchants(merchants, (s) => setProgress({ done: s.done, total: s.total }), {
        batchSize: 10, step: 'lab self-test', onBatch: (batch, _c, latency) => batch.forEach((m) => ms.set(m, latency / batch.length)),
      });
      if (fatal) setError(`On-device model stopped: ${fatal}`);
      else if (failed > 0) setError(`${failed} merchants could not be sorted and count as wrong.`);
      if (got.size === 0) return;
      const rows: SelfTestRow[] = SELF_TEST.map(([merchant, expected]) => ({ merchant, expected, got: got.get(merchant) ?? 'Other', ms: Math.round(ms.get(merchant) ?? 0) }));
      const r: SelfTestResult = {
        when: Date.now(), n: rows.length, totalMs: Math.round(performance.now() - t0),
        accuracy: Math.round((rows.filter((x) => x.expected === x.got).length / rows.length) * 1000) / 10,
        avgMs: Math.round(rows.reduce((a, x) => a + x.ms, 0) / rows.length), rows,
      };
      setResult(r); saveSelfTest(r);
    } catch (e) { setError(friendlyError(e)); } finally { setRunning(false); }
  }

  return (
    <section className="card space-y-5 p-6" aria-labelledby="lab-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="lab-h" className="flex items-center gap-2 text-xl font-semibold"><FlaskConical size={20} className="text-accent" aria-hidden /> Self-test lab and evidence</h2>
          <p className="mt-1 text-sm text-muted">{SELF_TEST.length} built-in labelled merchants (easy and tricky) sorted by Gemini Nano with no rules pre-pass. Results below come only from real runs on this machine.</p></div>
        <button className="btn btn-primary" disabled={!aiConfigured || running || device.info?.status !== 'ready'} onClick={() => void run()}>{running ? 'Running…' : 'Run self-test'}</button>
      </div>
      {device.info?.status !== 'ready' && <p className="text-sm text-muted">Prepare the on-device AI first (status must be Ready).</p>}
      {running && progress && <Progress value={(progress.done / progress.total) * 100} label="Self-test progress" />}
      {error && <Notice tone="error">{error}</Notice>}
      {saved ? (
        <>
          <div className="grid grid-cols-3 gap-4">
            {[['Accuracy', `${saved.accuracy}%`], ['Avg per merchant', `${saved.avgMs} ms`], ['Total time', `${(saved.totalMs / 1000).toFixed(1)} s`]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-paper p-4"><p className="text-xs font-semibold uppercase text-muted">{k}</p><p className="display num mt-1 text-3xl">{v}</p></div>))}
          </div>
          <p className="text-xs text-muted">Run {new Date(saved.when).toLocaleString()} · per-row time is batch time divided by batch size.</p>
          <details><summary className="cursor-pointer text-sm font-semibold">Per-merchant results</summary>
            <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Self-test results</caption>
              <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Merchant</th><th>Expected</th><th>Got</th><th className="text-right">ms</th></tr></thead>
              <tbody>{saved.rows.map((r) => <tr key={r.merchant} className="border-t border-line"><td className="py-1.5">{r.merchant}</td><td>{r.expected}</td>
                <td className={r.expected === r.got ? 'text-accent-dark' : 'font-semibold text-danger'}>{r.got}{r.expected === r.got ? ' ✓' : ' ✗'}</td><td className="num text-right">{r.ms}</td></tr>)}</tbody></table></div>
          </details>
        </>
      ) : <p className="rounded-xl bg-paper p-4 text-sm text-muted">No self-test result on this machine yet. Run the self-test to measure accuracy and speed.</p>}
    </section>
  );
}
