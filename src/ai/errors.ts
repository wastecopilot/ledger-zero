export class CloudDisabledError extends Error { constructor() { super('The cloud coach is switched off right now (remote kill switch).'); this.name = 'CloudDisabledError'; } }

/** Turn SDK / browser errors into plain language. */
export function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code ?? '';
  const all = `${code} ${msg}`.toLowerCase();
  if (err instanceof Error && (err.name === 'PayloadGuardError' || err.name === 'CloudDisabledError')) return msg;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You appear to be offline. Sorting still works, but the savings plan needs a connection.';
  if (/app.?check|appcheck/.test(all)) return 'App Check rejected the request. Register your debug token in Firebase console > App Check > Manage debug tokens (see SETUP.md), then retry.';
  if (/429|quota|resource.?exhausted|rate/.test(all)) return 'The free-tier quota or rate limit was reached. Wait a minute and retry.';
  if (/api.?key|permission|403|401|unauth|not enabled|has not been used|disabled/.test(all)) return 'Firebase refused the request. Check that Gemini Developer API is enabled in AI Logic and that your keys in .env.local are correct.';
  if (/failed to fetch|network|fetch-error|load failed/.test(all)) return 'Could not reach Gemini. Check your connection and retry.';
  if (/404|not found|model/.test(all) && /cloud|model/.test(all)) return `The cloud model name was not accepted (${msg}). Set Remote Config key cloud_model to a current stable model.`;
  return msg || 'Something went wrong.';
}

export class CloudNotSetUpError extends Error { constructor() { super('The cloud coach is not set up on this deployment.'); this.name = 'CloudNotSetUpError'; } }

export type CloudErrorKind = 'app-check' | 'quota' | 'unavailable' | 'network' | 'other';
/** Classifies a cloud failure without exposing raw error text to the user. */
export function cloudErrorKind(err: unknown): CloudErrorKind {
  const all = `${(err as { code?: string })?.code ?? ''} ${err instanceof Error ? err.message : String(err)}`.toLowerCase();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'network';
  if (/app.?check|appcheck|403|permission|unauth|401/.test(all)) return 'app-check';
  if (/429|quota|resource.?exhausted|rate.?limit/.test(all)) return 'quota';
  if (/503|unavailable|overloaded/.test(all)) return 'unavailable';
  if (/failed to fetch|network|fetch-error|load failed|timeout/.test(all)) return 'network';
  return 'other';
}
