import { useSyncExternalStore } from 'react';
import type { CloudRequest } from '../ai/run';
import type { CloudPacket } from '../core/packet';

/** UI-only state shared across pages: the last request that left the browser, and the last technical error. */
export interface Shared { req: CloudRequest; packet: CloudPacket; when: number; kind: 'savings plan' | 'question' }
interface State { shared: Shared | null; techError: string | null }

let state: State = { shared: null, techError: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const setShared = (s: Shared) => set({ shared: s });
export const setTechError = (e: string | null) => set({ techError: e });
export const clearUiStore = () => set({ shared: null, techError: null });
export const useUiStore = () => useSyncExternalStore(subscribe, () => state);
