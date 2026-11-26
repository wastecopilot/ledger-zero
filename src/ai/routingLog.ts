export type RanOn = 'on_device' | 'in_cloud';
/** bytesOut = whole request; dataBytes = the part that is your (anonymous) totals; the rest is fixed instructions + schema. */
export interface LogEntry { time: number; step: string; ranOn: RanOn; latencyMs: number; bytesOut: number; dataBytes: number }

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
    deviceCalls: log.length - cloud.length,
  };
}
