import { bankTransferName } from './display';

const PREFIX = /^(WDL TFR|DEP TFR|POS|DEBIT|CHECKCARD|CHECK CARD|PURCHASE|ACH|VISA|RECURRING|PMNT|PAYMENT TO|CARD)\b[\s:#-]*/;
const WRAPPER = /^(SQ|TST|SP|PAYPAL|PP|PYPL)\s*\*\s*/;

/**
 * Indian UPI narration, e.g. "WDL TFR UPI/DR/842873467889/PVR CINEMAS/ICIC/pvr@icici/Tickets 0012345678901 AT 01234 SAMPLEPURA".
 * Returns "PVR CINEMAS (pvr)"; a 10-digit phone handle becomes "(UPI P2P)"; null if not UPI.
 */
export function normalizeUpi(desc: string): string | null {
  const i = desc.toUpperCase().indexOf('UPI/');
  if (i < 0) return null;
  const tail = desc.slice(i).replace(/\s+\d{6,}\s+AT\s+\d+\s+.*$/i, '');
  const seg = tail.split('/').map((x) => x.trim());
  const kind = (seg[1] ?? '').toUpperCase();
  if (kind !== 'DR' && kind !== 'CR') return 'UPI CREDIT';
  const name = (seg[3] ?? '').toUpperCase().replace(/[^A-Z0-9&.' -]/g, ' ').replace(/\s+/g, ' ').trim() || 'UPI PAYMENT';
  const handle = seg.find((x) => x.includes('@')) ?? '';
  const pre = handle.split('@')[0].toLowerCase();
  if (/^\d{10}$/.test(pre)) return `${name} (UPI P2P)`;
  const hint = pre.replace(/[.\-_]?\d+.*$/, '').replace(/[^a-z]/g, '');
  return hint ? `${name} (${hint})` : name;
}

/** Reduce a raw bank description to a stable merchant key. */
export function normalizeMerchant(desc: string): string {
  const upi = normalizeUpi(desc);
  if (upi) return upi;
  const neft = bankTransferName(desc); // NEFT CR-<NAME>-<NOTE>
  if (neft) return neft;
  let s = desc.toUpperCase().trim();
  for (let i = 0; i < 3; i++) s = s.replace(PREFIX, '');
  s = s.replace(WRAPPER, '');
  s = s.replace(/\*[A-Z0-9]{3,}\s*$/, ''); // trailing ref code: AMZN MKTP US*2K3
  s = s.replace(/\*/g, ' ');
  s = s.replace(/#\s*\d+/g, ' ');
  s = s.replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ');
  s = s.replace(/\b[A-Z]*\d[A-Z0-9]*\b/g, ' '); // store numbers, reference codes
  s = s.replace(/[^A-Z0-9&'./ -]/g, ' ').replace(/\s+/g, ' ').trim();
  let words = s.split(' ').filter(Boolean);
  if (words.length > 2 && /^[A-Z]{2}$/.test(words[words.length - 1])) words = words.slice(0, -1);
  return words.slice(0, 3).join(' ') || desc.toUpperCase().trim().slice(0, 24);
}
