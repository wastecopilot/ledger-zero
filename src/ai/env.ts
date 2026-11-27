const e = import.meta.env;

export const firebaseConfig = {
  apiKey: e.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: e.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: e.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: e.VITE_FIREBASE_APP_ID as string | undefined,
};

const ENV_NAMES: Record<keyof typeof firebaseConfig, string> = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

// The App Check debug token is read only inside the DEV-only branch in firebase.ts (never in production bundles).
export const recaptchaSiteKey = (e.VITE_RECAPTCHA_SITE_KEY as string | undefined)?.trim() || undefined;
/** "v3" selects ReCaptchaV3Provider; anything else uses reCAPTCHA Enterprise. */
export const recaptchaProvider: 'enterprise' | 'v3' = (e.VITE_RECAPTCHA_PROVIDER as string | undefined)?.trim().toLowerCase() === 'v3' ? 'v3' : 'enterprise';

export interface ConfigStatus {
  /** Firebase web config present: on-device AI (through Firebase AI Logic) can run. */
  ok: boolean;
  missing: string[];
  appCheck: 'debug' | 'recaptcha-enterprise' | 'recaptcha-v3' | 'missing';
  /** App Check available too: the cloud coach can be used. */
  cloudReady: boolean;
}

export function configStatus(): ConfigStatus {
  const missing = (Object.keys(firebaseConfig) as (keyof typeof firebaseConfig)[])
    .filter((k) => !firebaseConfig[k]?.trim())
    .map((k) => ENV_NAMES[k]);
  const appCheck: ConfigStatus['appCheck'] = e.DEV ? 'debug' : recaptchaSiteKey ? (recaptchaProvider === 'v3' ? 'recaptcha-v3' : 'recaptcha-enterprise') : 'missing';
  const ok = missing.length === 0;
  return { ok, missing, appCheck, cloudReady: ok && appCheck !== 'missing' };
}
