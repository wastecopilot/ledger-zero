import { useSyncExternalStore } from 'react';
import type { CloudRequest } from '../ai/run';
import type { CloudPacket } from '../core/packet';

/**
 * UI-only state shared across pages: the last request that left the browser (anonymous category totals and the
 * fixed request text) and the last technical error. The last request is mirrored to sessionStorage so the
 * Under the hood page keeps it after a reload. It contains no transactions.
 */
export interface Shared { req: CloudRequest; packet: CloudPacket; when: number; kind: 'savings plan' | 'question' }
interface State { shared: Shared | null; techError: string | null }

const KEY = 'lz.session.shared';
const restore = (): Shared | null => { try { const v = sessionStorage.getItem(KEY); return v ? (JSON.parse(v) as Shared) : null; } catch { return null; } };

let state: State = { shared: restore(), techError: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const setShared = (s: Shared) => {
  try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
  set({ shared: s });
};
export const setTechError = (e: string | null) => set({ techError: e });
export const clearUiStore = () => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } set({ shared: null, techError: null }); };
export const useUiStore = () => useSyncExternalStore(subscribe, () => state);
