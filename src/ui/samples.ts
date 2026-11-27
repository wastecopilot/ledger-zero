/** The two built-in, made-up sample statements. Both go through the same parsing path as any uploaded file. */
export type SampleId = 'inr' | 'usd';
export const SAMPLES: Record<SampleId, { url: string; name: string; label: string }> = {
  inr: { url: '/sample-statement-inr.csv', name: 'sample-statement-inr.csv', label: 'rupee' },
  usd: { url: '/sample-statement.csv', name: 'sample-statement.csv', label: 'dollar' },
};

/** Rupees for browsers set to en-IN or the Asia/Kolkata time zone, dollars otherwise. */
export function preferredSample(language?: string, timeZone?: string): SampleId {
  const lang = language ?? (typeof navigator !== 'undefined' ? navigator.language : '');
  let tz = timeZone;
  if (tz === undefined) { try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { tz = ''; } }
  return /^en-IN$/i.test(lang ?? '') || tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta' ? 'inr' : 'usd';
}
export const otherSample = (id: SampleId): SampleId => (id === 'inr' ? 'usd' : 'inr');
/** "Prefer dollars? Try the dollar sample" / "Prefer rupees? Try the rupee sample" */
export const switchLabel = (current: SampleId) => (otherSample(current) === 'usd' ? 'Prefer dollars? Try the dollar sample' : 'Prefer rupees? Try the rupee sample');

export async function fetchSample(id: SampleId): Promise<{ name: string; text: string }> {
  const s = SAMPLES[id];
  const res = await fetch(s.url);
  return { name: s.name, text: await res.text() };
}
