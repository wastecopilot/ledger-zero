import { getLocalModel } from './firebase';
import { logTiming } from './routingLog';

export type DeviceStatus = 'unsupported' | 'downloadable' | 'downloading' | 'ready';
export interface DeviceInfo { status: DeviceStatus; detail: string }

interface LanguageModelStatic { availability(o?: unknown): Promise<string>; create?(o?: unknown): Promise<{ destroy?: () => void }> }
const LM = (): LanguageModelStatic | undefined => (globalThis as unknown as { LanguageModel?: LanguageModelStatic }).LanguageModel;

const OPTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
const ms = (t0: number) => Math.round(performance.now() - t0);

/** Reports Chrome's built-in model availability. Does not download anything. */
export async function checkDevice(): Promise<DeviceInfo> {
  const lm = LM();
  if (!lm) return { status: 'unsupported', detail: 'This browser has no built-in Prompt API (use desktop Chrome 139+ with the flag from SETUP.md).' };
  try {
    const a = await lm.availability(OPTS);
    if (a === 'available') return { status: 'ready', detail: 'Gemini Nano is ready on this device.' };
    if (a === 'downloading') return { status: 'downloading', detail: 'The model is downloading.' };
    if (a === 'downloadable') return { status: 'downloadable', detail: 'Supported. Click "Prepare on-device AI" to download the model (about 22 GB free disk needed).' };
    return { status: 'unsupported', detail: 'Chrome reports the on-device model is unavailable on this hardware or profile.' };
  } catch (e) {
    return { status: 'unsupported', detail: `Could not query the on-device model: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * Must be called from a user click (Chrome requires user activation to download).
 * Uses the same model instance as sorting, so the SDK's download wait applies to the sort calls too.
 */
export async function prepareDevice(onProgress: (fraction: number) => void): Promise<void> {
  const t0 = performance.now();
  try { await getLocalModel().initializeDeviceModel(onProgress); }
  finally { logTiming('model download / init', ms(t0)); }
}

// ---- warm-up: load the model into memory before the first prompt (never downloads) ----
let warmSession: { destroy?: () => void } | null = null;
let warming: Promise<boolean> | null = null;

/**
 * If the model is already "available", create one session in the background and hold it, so Chrome keeps the
 * model loaded and the first sorting prompt is not cold. Returns false (and does nothing) if a download would be needed.
 */
export function warmUp(): Promise<boolean> {
  if (warmSession) return Promise.resolve(true);
  if (warming) return warming;
  warming = (async () => {
    const lm = LM();
    if (!lm?.create) return false;
    let t0 = performance.now();
    const a = await lm.availability(OPTS);
    logTiming('availability check', ms(t0));
    if (a !== 'available') return false; // never trigger a download without a click
    t0 = performance.now();
    warmSession = await lm.create(OPTS);
    logTiming('session create (warm-up, model loaded)', ms(t0));
    return true;
  })().catch(() => false).finally(() => { warming = null; });
  return warming;
}
