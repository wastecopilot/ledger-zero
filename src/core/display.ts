/** Human-friendly merchant names. Display only: the normalised merchant key (cache, corrections) is unchanged. */
const ACRONYMS = new Set(['UPI', 'ATM', 'AMC', 'NEFT', 'IMPS', 'RTGS', 'PVR', 'BMTC', 'BESCOM', 'IRCTC', 'KFC', 'AWS', 'HDFC', 'SBI', 'ICICI', 'VZW', 'CVS', 'IKEA', 'USA', 'US', 'UK', 'AT&T']);
const SPECIAL: Record<string, string> = {
  'UPI CREDIT': 'UPI credit',
  'INTEREST CREDIT': 'Interest',
  'ATM WDL ATM': 'ATM cash withdrawal',
  'ATM WDL': 'ATM cash withdrawal',
  'ATMCARD AMC': 'ATM card annual charge',
};

/** "NEFT CR-ACME TECH PVT LTD-SALARY" / "IMPS/RTGS CR-..." -> "ACME TECH PVT LTD" (null if not such a narration). */
export function bankTransferName(desc: string): string | null {
  const m = /\b(?:NEFT|IMPS|RTGS)(?:\/(?:NEFT|IMPS|RTGS))*\s*(?:CR|DR)?\s*-\s*([^-]+)/i.exec(desc);
  const name = m?.[1].trim().replace(/\s+/g, ' ');
  return name ? name.toUpperCase() : null;
}

function titleWord(w: string): string {
  if (ACRONYMS.has(w.toUpperCase())) return w.toUpperCase();
  // each part between "/" or "-" is checked on its own; capitalise its first letter ("Joe's", "Apple.com", "\"Deli\"")
  return w.split(/([-/])/).map((part) => {
    const core = part.replace(/[^A-Za-z0-9&]/g, '').toUpperCase();
    if (ACRONYMS.has(core)) return part.toUpperCase();
    return part.toLowerCase().replace(/[a-z]/, (c) => c.toUpperCase());
  }).join('');
}

export function displayName(merchant: string): string {
  const key = merchant.replace(/\s*\([^)]*\)\s*$/, '').trim().replace(/\s+/g, ' ');
  const up = key.toUpperCase();
  if (SPECIAL[up]) return SPECIAL[up];
  const name = bankTransferName(key) ?? key;
  return name.split(' ').filter(Boolean).map(titleWord).join(' ') || merchant;
}
