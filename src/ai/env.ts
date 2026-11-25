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

export const appCheckDebugToken = (e.VITE_APPCHECK_DEBUG_TOKEN as string | undefined) || undefined;
export const recaptchaSiteKey = (e.VITE_RECAPTCHA_SITE_KEY as string | undefined) || undefined;

export interface ConfigStatus {
  ok: boolean;
  missing: string[];
  appCheck: 'debug-token' | 'recaptcha' | 'debug-token-will-be-printed' | 'missing';
}

export function configStatus(): ConfigStatus {
  const missing = (Object.keys(firebaseConfig) as (keyof typeof firebaseConfig)[])
    .filter((k) => !firebaseConfig[k]?.trim())
    .map((k) => ENV_NAMES[k]);
  const appCheck = appCheckDebugToken ? 'debug-token' : recaptchaSiteKey ? 'recaptcha' : e.DEV ? 'debug-token-will-be-printed' : 'missing';
  return { ok: missing.length === 0 && appCheck !== 'missing', missing, appCheck };
}
