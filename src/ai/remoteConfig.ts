import { fetchAndActivate, getBoolean, getRemoteConfig, getString } from 'firebase/remote-config';
import { configStatus } from './env';
import { DEFAULT_CLOUD_MODEL, getFirebase } from './firebase';

export interface RuntimeConfig { cloud_model: string; categories_version: string; coach_prompt_version: string; cloud_enabled: boolean }
export const CONFIG_DEFAULTS: RuntimeConfig = {
  cloud_model: DEFAULT_CLOUD_MODEL, categories_version: '1', coach_prompt_version: '1', cloud_enabled: true,
};

let current: RuntimeConfig = { ...CONFIG_DEFAULTS };
let loading: Promise<RuntimeConfig> | null = null;

/** Fetch Remote Config once. Any failure (offline, not published, blocked) silently keeps the in-code defaults. */
export function loadRuntimeConfig(): Promise<RuntimeConfig> {
  if (loading) return loading;
  loading = (async () => {
    if (!configStatus().ok || typeof window === 'undefined') return current;
    try {
      const rc = getRemoteConfig(getFirebase().app);
      rc.settings.minimumFetchIntervalMillis = 3_600_000;
      rc.settings.fetchTimeoutMillis = 5000;
      rc.defaultConfig = { ...CONFIG_DEFAULTS };
      await fetchAndActivate(rc);
      const name = getString(rc, 'cloud_model').trim();
      current = {
        cloud_model: name || CONFIG_DEFAULTS.cloud_model,
        categories_version: getString(rc, 'categories_version') || CONFIG_DEFAULTS.categories_version,
        coach_prompt_version: getString(rc, 'coach_prompt_version') || CONFIG_DEFAULTS.coach_prompt_version,
        cloud_enabled: getBoolean(rc, 'cloud_enabled'),
      };
    } catch {
      /* never break the app */
    }
    return current;
  })();
  return loading;
}
export const getRuntimeConfig = () => current;
