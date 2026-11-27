export type RanOn = 'on_device' | 'in_cloud';
/** bytesOut = whole request; dataBytes = the part that is your (anonymous) totals; the rest is fixed instructions + schema. */
/** kind 'timing' = a measured on-device step (availability check, model init, session create) that is not a prompt call. */
export interface LogEntry { time: number; step: string; ranOn: RanOn; latencyMs: number; bytesOut: number; dataBytes: number; kind?: 'call' | 'timing' | 'error' }

let entries: LogEntry[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const appendLog = (e: Omit<LogEntry, 'time'>) => { entries = [...entries, { ...e, time: Date.now() }]; emit(); };
export const resetLog = () => { entries = []; emit(); };
export const getLog = () => entries;
export const subscribeLog = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function logTotals(log: LogEntry[] = entries) {
  const cloud = log.filter((e) => e.ranOn === 'in_cloud');
  return {
    cloudCalls: cloud.length,
    bytesToCloud: cloud.reduce((a, e) => a + e.bytesOut, 0),
    dataToCloud: cloud.reduce((a, e) => a + e.dataBytes, 0),
    deviceCalls: log.filter((e) => e.ranOn === 'on_device' && e.kind !== 'timing').length,
  };
}

/** Records a measured on-device step in the routing log and the console. Nothing leaves the browser. */
export function logTiming(step: string, latencyMs: number) {
  appendLog({ step, ranOn: 'on_device', latencyMs, bytesOut: 0, dataBytes: 0, kind: 'timing' });
  console.info(`[Ledger Zero] ${step}: ${latencyMs} ms (on this laptop, 0 bytes sent)`);
}
