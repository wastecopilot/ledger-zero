import { useSyncExternalStore } from 'react';
import type { SortStats } from '../ai/categorize';
import { getLog, subscribeLog, type LogEntry } from '../ai/routingLog';

/**
 * Tab-session copy of the Under the hood data, kept in sessionStorage so the page survives a reload.
 * Contains no transactions: only counters, step names, latency, byte sizes (the last request with its
 * anonymous category totals is persisted separately by store.ts).
 */
const LOG_KEY = 'lz.session.log';
const STATS_KEY = 'lz.session.stats';

const read = <T,>(k: string, fallback: T): T => { try { const v = sessionStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

interface State { log: LogEntry[]; stats: SortStats | null }
let state: State = { log: read<LogEntry[]>(LOG_KEY, []), stats: read<SortStats | null>(STATS_KEY, null) };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Mirror the live log: append new entries; a reset of the live log (new file) keeps the session history.
let seen = 0;
subscribeLog(() => {
  const live = getLog();
  if (live.length < seen) seen = 0;
  if (live.length > seen) {
    state = { ...state, log: [...state.log, ...live.slice(seen)] };
    seen = live.length;
    write(LOG_KEY, state.log); emit();
  }
});

export function recordStats(stats: SortStats | null) {
  if (!stats || JSON.stringify(stats) === JSON.stringify(state.stats)) return;
  state = { ...state, stats }; write(STATS_KEY, stats); emit();
}
export function clearSessionData() {
  state = { log: [], stats: null }; seen = getLog().length;
  try { sessionStorage.removeItem(LOG_KEY); sessionStorage.removeItem(STATS_KEY); } catch { /* ignore */ }
  emit();
}
export const useSessionData = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);
