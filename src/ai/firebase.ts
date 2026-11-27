import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider, type AppCheck } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type AI, type GenerativeModel } from 'firebase/ai';
import { configStatus, firebaseConfig, recaptchaProvider, recaptchaSiteKey } from './env';
import { errorDetails } from './errors';

/** Default cloud model: stable, non-preview, Spark-plan friendly (see Firebase AI Logic models page). Remote Config key `cloud_model` overrides it. */
export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

let app: FirebaseApp | null = null;
let ai: AI | null = null;
let appCheck: AppCheck | null = null;

export function getFirebase(): { app: FirebaseApp; ai: AI } {
  if (!configStatus().ok) throw new Error('Firebase keys missing, see SETUP.md');
  if (!app) {
    app = initializeApp(firebaseConfig as Record<string, string>);
    // App Check is initialised before getAI(), so it is in place before any Firebase AI call.
    if (import.meta.env.DEV) {
      // DEV ONLY: debug provider. Empty/"true" token => Firebase generates one and prints it in the console.
      // This is the only place the debug token is read; Vite removes this branch from production builds.
      const t = (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined)?.trim();
      (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = t && t.toLowerCase() !== 'true' ? t : true;
      appCheck = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey ?? 'debug-mode-no-site-key'), isTokenAutoRefreshEnabled: true });
    } else if (recaptchaSiteKey) {
      // PRODUCTION: reCAPTCHA Enterprise (default) or v3 when VITE_RECAPTCHA_PROVIDER=v3.
      appCheck = initializeAppCheck(app, {
        provider: recaptchaProvider === 'v3' ? new ReCaptchaV3Provider(recaptchaSiteKey) : new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    }
    // Production without a site key: no App Check. On-device sorting still works; the cloud coach is disabled (configStatus().cloudReady).
    ai = getAI(app, { backend: new GoogleAIBackend() });
  }
  return { app: app!, ai: ai! };
}

const ON_DEVICE_OPTIONS = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

import { CATEGORIES } from '../core/categories';

/** Structured output for sorting: one item per merchant index with a category from the fixed enum. */
export const SORT_SCHEMA = {
  type: 'object',
  properties: {
    items: { type: 'array', items: { type: 'object', properties: { i: { type: 'integer' }, category: { type: 'string', enum: [...CATEGORIES] } }, required: ['i', 'category'] } },
  },
  required: ['items'],
};

const localCache = new Map<string, GenerativeModel>();
/**
 * On-device model. ONLY_ON_DEVICE throws instead of falling back to the cloud.
 * `schema` (JSON Schema) becomes the Prompt API responseConstraint for structured output.
 */
export function getLocalModel(schema: object = SORT_SCHEMA): GenerativeModel {
  const key = schema ? JSON.stringify(schema) : '';
  let m = localCache.get(key);
  if (!m) {
    m = getGenerativeModel(getFirebase().ai, {
      mode: InferenceMode.ONLY_ON_DEVICE,
      onDeviceParams: {
        createOptions: ON_DEVICE_OPTIONS,
        ...(schema ? { promptOptions: { responseConstraint: schema } } : {}),
      },
    });
    localCache.set(key, m);
  }
  return m;
}

/** Cloud model. ONLY_IN_CLOUD: used only for anonymous, guard-validated category totals. */
export function getCloudModel(modelName: string, systemInstruction: string, responseSchema: import('firebase/ai').Schema): GenerativeModel {
  return getGenerativeModel(getFirebase().ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: modelName,
      systemInstruction,
      generationConfig: { responseMimeType: 'application/json', responseSchema },
    },
  });
}

/** Initialise Firebase + App Check at page load and request one token so the debug token prints right away. */
export async function initAppCheckAtStart(): Promise<void> {
  if (!configStatus().ok) return;
  try {
    getFirebase();
    if (!appCheck) return;
    if (import.meta.env.DEV) console.info('App Check: register the debug token printed above in Firebase console > App Check > Apps > Manage debug tokens, then put it in .env.local as VITE_APPCHECK_DEBUG_TOKEN');
    await getToken(appCheck);
  } catch (e) {
    console.warn('App Check getToken failed:', e instanceof Error ? e.message : String(e));
  }
}

/**
 * Requests an App Check token and reports only PASS/FAIL with the SDK error code and HTTP status.
 * The token itself is never returned or logged, and no AI call is made.
 */
export async function checkAppCheck(): Promise<{ ok: boolean; skipped?: boolean; code?: string; httpStatus?: number }> {
  if (!configStatus().ok) return { ok: false, skipped: true, code: 'config-missing' };
  getFirebase();
  if (!appCheck) return { ok: false, skipped: true, code: 'app-check-not-configured' };
  try {
    const r = await getToken(appCheck, false);
    return { ok: !!r?.token };
  } catch (e) {
    const d = errorDetails(e);
    return { ok: false, code: d.code, httpStatus: d.httpStatus };
  }
}
