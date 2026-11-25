import { getLocalModel } from './firebase';

export type DeviceStatus = 'unsupported' | 'downloadable' | 'downloading' | 'ready';
export interface DeviceInfo { status: DeviceStatus; detail: string }

interface LanguageModelStatic { availability(o?: unknown): Promise<string> }
const LM = (): LanguageModelStatic | undefined => (globalThis as unknown as { LanguageModel?: LanguageModelStatic }).LanguageModel;

const OPTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };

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

/** Must be called from a user click (Chrome requires user activation to download). */
export async function prepareDevice(onProgress: (fraction: number) => void): Promise<void> {
  await getLocalModel().initializeDeviceModel(onProgress);
}
