import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type AI, type GenerativeModel } from 'firebase/ai';
import { appCheckDebugToken, configStatus, firebaseConfig, recaptchaSiteKey } from './env';

/** Default cloud model: stable, non-preview, Spark-plan friendly (see Firebase AI Logic models page). Remote Config key `cloud_model` overrides it. */
export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

let app: FirebaseApp | null = null;
let ai: AI | null = null;
let appCheck: AppCheck | null = null;

export function getFirebase(): { app: FirebaseApp; ai: AI } {
  if (!configStatus().ok) throw new Error('Firebase keys missing, see SETUP.md');
  if (!app) {
    app = initializeApp(firebaseConfig as Record<string, string>);
    // App Check: in dev always use the debug provider. Empty/"true" token => Firebase generates and prints one.
    const dev = import.meta.env.DEV;
    const real = appCheckDebugToken && appCheckDebugToken.toLowerCase() !== 'true' ? appCheckDebugToken : undefined;
    if (dev || real) (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = real ?? true;
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey ?? 'debug-mode-no-site-key'),
      isTokenAutoRefreshEnabled: true,
    });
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
    if (import.meta.env.DEV) console.info('App Check: register the debug token printed above in Firebase console > App Check > Apps > Manage debug tokens, then put it in .env.local as VITE_APPCHECK_DEBUG_TOKEN');
    await getToken(appCheck!);
  } catch (e) {
    console.warn('App Check getToken failed:', e instanceof Error ? e.message : String(e));
  }
}
