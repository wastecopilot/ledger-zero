import { useState } from 'react';
import { classifyMerchants } from '../ai/categorize';
import { friendlyError } from '../ai/errors';
import { SELF_TEST, saveSelfTest, type SelfTestResult, type SelfTestRow } from '../data/selftest';
import { DevicePanel, Link, Notice } from './common';
import type { DeviceState } from './useDevice';

export function Lab({ device, aiConfigured }: { device: DeviceState; aiConfigured: boolean }) {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<SelfTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setRunning(true); setError(null); setResult(null);
    const merchants = SELF_TEST.map(([m]) => m);
    const ms = new Map<string, number>();
    const t0 = performance.now();
    try {
      // No rules pre-pass: every merchant goes to the on-device model.
      const { result: got, fatal, failed } = await classifyMerchants(merchants, (s) => setProgress({ done: s.done, total: s.total }), {
        batchSize: 10, step: 'lab self-test',
        onBatch: (batch, _c, latency) => batch.forEach((m) => ms.set(m, latency / batch.length)),
      });
      if (fatal) setError(`On-device model stopped: ${fatal}`);
      else if (failed > 0) setError(`${failed} merchants could not be sorted and count as wrong.`);
      const totalMs = Math.round(performance.now() - t0);
      const rows: SelfTestRow[] = SELF_TEST.map(([merchant, expected]) => ({ merchant, expected, got: got.get(merchant) ?? 'Other', ms: Math.round(ms.get(merchant) ?? 0) }));
      if (got.size === 0) return;
      const r: SelfTestResult = {
        when: Date.now(), n: rows.length, totalMs,
        accuracy: Math.round((rows.filter((x) => x.expected === x.got).length / rows.length) * 1000) / 10,
        avgMs: Math.round(rows.reduce((a, x) => a + x.ms, 0) / rows.length), rows,
      };
      setResult(r); saveSelfTest(r);
    } catch (e) {
      setError(friendlyError(e));
    } finally { setRunning(false); }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      <div>
        <h1 className="display text-4xl">Lab</h1>
        <p className="mt-2 max-w-2xl text-muted">Test this laptop's built-in AI before you load a statement. Nothing here leaves your device, and the built-in labelled merchants are sorted by the on-device model with no rules shortcut.</p>
      </div>

      <section className="card space-y-4 p-6" aria-labelledby="dev-h">
        <h2 id="dev-h" className="text-lg font-semibold">1. Device</h2>
        <DevicePanel device={device} aiConfigured={aiConfigured} />
      </section>

      <section className="card space-y-4 p-6" aria-labelledby="st-h">
        <h2 id="st-h" className="text-lg font-semibold">2. Self-test ({SELF_TEST.length} labelled merchants)</h2>
        <button className="btn btn-primary" disabled={!aiConfigured || running || device.info?.status !== 'ready'} onClick={() => void run()}>
          {running ? 'Running…' : 'Run self-test'}
        </button>
        {device.info?.status !== 'ready' && <p className="text-sm text-muted">Prepare the on-device AI first (status must be Ready).</p>}
        {running && progress && (
          <div role="progressbar" aria-label="Self-test progress" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} className="h-2 w-full overflow-hidden rounded-full bg-line">
            <div className="h-full bg-accent transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {result && (
          <>
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Accuracy" value={`${result.accuracy}%`} />
              <Stat label="Avg per merchant" value={`${result.avgMs} ms`} />
              <Stat label="Total time" value={`${(result.totalMs / 1000).toFixed(1)} s`} />
            </div>
            <p className="text-xs text-muted">Per-row time is the batch time divided by batch size. Saved to this browser for the dashboard's evidence panel.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Self-test results per merchant</caption>
                <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Merchant</th><th>Expected</th><th>Got</th><th className="text-right">ms</th></tr></thead>
                <tbody>
                  {result.rows.map((r) => (
                    <tr key={r.merchant} className="border-t border-line">
                      <td className="py-1.5">{r.merchant}</td><td>{r.expected}</td>
                      <td className={r.expected === r.got ? 'text-accent-dark' : 'font-semibold text-danger'}>{r.got}{r.expected === r.got ? ' ✓' : ' ✗'}</td>
                      <td className="num text-right">{r.ms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      <Link to="/" className="btn btn-ghost">← Back to Ledger Zero</Link>
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl bg-paper p-4"><p className="text-xs font-semibold uppercase text-muted">{label}</p><p className="display num mt-1 text-3xl">{value}</p></div>
);
