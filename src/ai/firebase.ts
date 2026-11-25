import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type AI, type GenerativeModel } from 'firebase/ai';
import { appCheckDebugToken, configStatus, firebaseConfig, recaptchaSiteKey } from './env';

/** Default cloud model: stable, non-preview, Spark-plan friendly (see Firebase AI Logic models page). Remote Config key `cloud_model` overrides it. */
export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

let app: FirebaseApp | null = null;
let ai: AI | null = null;

export function getFirebase(): { app: FirebaseApp; ai: AI } {
  if (!configStatus().ok) throw new Error('Firebase keys missing, see SETUP.md');
  if (!app) {
    app = initializeApp(firebaseConfig as Record<string, string>);
    // App Check: debug provider when a debug token is set (or in dev, where the SDK prints one), otherwise reCAPTCHA Enterprise.
    if (appCheckDebugToken) (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;
    else if (import.meta.env.DEV && !recaptchaSiteKey) (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    initializeAppCheck(app, {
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

const localCache = new Map<string, GenerativeModel>();
/**
 * On-device model. ONLY_ON_DEVICE throws instead of falling back to the cloud.
 * `schema` (JSON Schema) becomes the Prompt API responseConstraint for structured output.
 */
export function getLocalModel(schema?: object): GenerativeModel {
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
