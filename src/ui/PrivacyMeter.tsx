import { useEffect, useSyncExternalStore } from 'react';
import { getLog, logTotals, subscribeLog } from '../ai/routingLog';
import { RanOnBadge } from './common';
import { kb } from './format';
import type { Ledger } from './useLedger';

export const useLog = () => useSyncExternalStore(subscribeLog, getLog);

export function PrivacyMeter({ ledger, onOpenLog }: { ledger: Ledger; onOpenLog: () => void }) {
  const log = useLog();
  const t = logTotals(log);
  const st = ledger.stats;
  const items: [string, string][] = [
    ['In your file', String(st?.total ?? ledger.raw.length)],
    ['Sorted by rules', String(st?.rules ?? 0)],
    ['Sorted by on-device AI', String((st?.ai ?? 0))],
    ['Transactions uploaded', '0'],
    ['Your data sent to cloud', kb(t.dataToCloud)],
    ['Cloud calls', String(t.cloudCalls)],
  ];
  return (
    <div className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur" role="group" aria-label="Privacy meter">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-2.5">
        <span className="flex items-center gap-2 text-sm font-semibold text-accent-dark"><RanOnBadge ranOn="on_device" /> Privacy meter</span>
        {items.map(([k, v]) => (
          <span key={k} className="text-xs text-muted"><span className={`display num mr-1 text-lg ${k === 'Transactions uploaded' ? 'text-accent-dark' : 'text-ink'}`}>{v}</span>{k}
            {k === 'Your data sent to cloud' && <span className="num ml-1 text-[11px]">({kb(t.bytesToCloud)} total request)</span>}</span>
        ))}
        <button className="btn btn-ghost ml-auto !px-3 !py-1 text-sm" onClick={onOpenLog}>Routing log</button>
      </div>
    </div>
  );
}

export function RoutingDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const log = useLog();
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/30" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="Routing log" className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h2 className="display text-2xl">Routing log</h2><button autoFocus className="btn btn-ghost !py-1" onClick={onClose}>Close</button></div>
        <p className="mt-1 text-sm text-muted">Every AI call: where it ran, how long it took, and how many bytes left this laptop: your totals vs. fixed instructions and answer format (no data about you).</p>
        {log.length === 0 ? <p className="mt-8 text-center text-sm text-muted">No AI calls yet.</p> : (
          <ol className="mt-4 divide-y divide-line">
            {[...log].reverse().map((e, i) => (
              <li key={e.time + '-' + i} className="flex items-center gap-3 py-2.5 text-sm">
                <RanOnBadge ranOn={e.ranOn} /><span className="flex-1">{e.step}</span>
                <span className="num text-muted">{e.latencyMs} ms</span><span className="num w-36 text-right text-xs text-muted">{e.ranOn === 'in_cloud' ? <>Your totals: {kb(e.dataBytes)}<br />Fixed: {kb(e.bytesOut - e.dataBytes)}</> : '0 B'}</span>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
