/** Human-friendly merchant names. Display only: the normalised merchant key (cache, corrections) is unchanged. */
const ACRONYMS = new Set(['UPI', 'ATM', 'AMC', 'NEFT', 'IMPS', 'RTGS', 'PVR', 'BMTC', 'BESCOM', 'IRCTC', 'KFC', 'AWS', 'HDFC', 'SBI', 'ICICI', 'VZW', 'CVS', 'IKEA', 'USA', 'US', 'UK', 'AT&T']);
/** Brand spellings that title case gets wrong. */
const WORD_CASE: Record<string, string> = { OPENAI: 'OpenAI', BIGBASKET: 'BigBasket', CHATGPT: 'ChatGPT', YOUTUBE: 'YouTube', PAYPAL: 'PayPal', IPHONE: 'iPhone' };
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
  if (WORD_CASE[w.toUpperCase()]) return WORD_CASE[w.toUpperCase()];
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
  const name = (bankTransferName(key) ?? key).replace(/\.COM\b/i, '');
  let words = name.split(' ').filter(Boolean);
  // Drop a trailing "COM" and US legal endings (LLC, INC); keep e.g. "Pvt Ltd" as is.
  while (words.length > 1 && /^(COM|LLC|INC\.?)$/i.test(words[words.length - 1])) words = words.slice(0, -1);
  return words.map(titleWord).join(' ') || merchant;
}
