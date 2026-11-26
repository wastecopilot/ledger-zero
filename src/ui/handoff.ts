/**
 * In-memory handoff from the landing page to /app. Never persisted (no localStorage / sessionStorage):
 * the File object only lives in this module until the workspace consumes it.
 */
export type Handoff = { kind: 'file'; file: File } | { kind: 'sample' };
let pending: Handoff | null = null;

export const setHandoff = (h: Handoff) => { pending = h; };
/** Returns the pending handoff once and clears it. */
export const takeHandoff = (): Handoff | null => { const h = pending; pending = null; return h; };

/** True while a handoff is waiting (does not consume it). */
export const hasHandoff = () => pending !== null;
