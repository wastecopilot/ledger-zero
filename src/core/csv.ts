import Papa from 'papaparse';
import type { RawTxn } from './categories';

export type DateOrder = 'MDY' | 'DMY';
export type Currency = 'USD' | 'INR' | 'EUR' | 'GBP';
export const CURRENCIES: Currency[] = ['USD', 'INR', 'EUR', 'GBP'];

export interface ColumnMapping { date: string; description: string; amount?: string; debit?: string; credit?: string }
export interface ParseResult {
  headers: string[];
  mapping: ColumnMapping | null;
  txns: RawTxn[];
  skipped: number;
  /** Most amounts are positive: the file probably lists spending as positive numbers. */
  mostlyPositive: boolean;
  dateOrder: DateOrder;
  /** No date in the file decides between day-first and month-first. */
  dateAmbiguous: boolean;
  currency: Currency;
  error?: string;
}

/** Strips currency marks, thousands/Indian grouping, CR/DR suffixes; parentheses and leading/trailing minus mean negative. */
export function parseAmount(input: string | undefined | null): number | null {
  if (input == null) return null;
  let t = String(input).trim();
  if (!t || t === '-') return null;
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  t = t.replace(/^(INR|Rs\.?|USD|EUR|GBP)\s*/i, '');
  if (/\s*DR\.?$/i.test(t)) { neg = true; t = t.replace(/\s*DR\.?$/i, ''); }
  t = t.replace(/\s*CR\.?$/i, '').replace(/[$£€₹,\s]/g, '');
  if (t.startsWith('-')) { neg = true; t = t.slice(1); }
  else if (t.startsWith('+')) t = t.slice(1);
  if (t.endsWith('-')) { neg = true; t = t.slice(0, -1); }
  t = t.replace(/^[$£€₹]/, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const v = parseFloat(t);
  return neg ? -v : v;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, mo: number, d: number) => (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100 ? null : `${y}-${pad(mo)}-${pad(d)}`);

export function parseDate(input: string | undefined | null, order: DateOrder = 'MDY'): string | null {
  if (!input) return null;
  const t = input.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return iso(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(t))) {
    let y = +m[3]; if (y < 100) y += 2000;
    const [a, b] = [+m[1], +m[2]];
    return order === 'DMY' ? iso(y, b, a) : iso(y, a, b);
  }
  if ((m = /^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s,-]+(\d{2,4})$/.exec(t))) {
    const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1; let y = +m[3]; if (y < 100) y += 2000;
    return mo ? iso(y, mo, +m[1]) : null;
  }
  if (/[a-z]/i.test(t)) {
    const dt = new Date(t);
    return isNaN(dt.getTime()) ? null : iso(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  return null;
}

/** Scan all a/b/yy dates: a first part above 12 means day-first, a second part above 12 means month-first. */
export function detectDateOrder(values: string[]): { order: DateOrder; ambiguous: boolean } {
  let dmy = false, mdy = false, any = false;
  for (const v of values) {
    const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/.exec(v ?? '');
    if (!m) continue;
    any = true;
    if (+m[1] > 12) dmy = true;
    if (+m[2] > 12) mdy = true;
  }
  if (dmy && !mdy) return { order: 'DMY', ambiguous: false };
  if (mdy && !dmy) return { order: 'MDY', ambiguous: false };
  return { order: 'MDY', ambiguous: any };
}

export function detectCurrency(text: string): Currency {
  if (/₹|\bINR\b|\bRs\.?\s?\d/.test(text) || /\b\d{1,2},\d{2},\d{3}\.\d{2}\b/.test(text)) return 'INR'; // ₹, INR, Rs or lakh digit grouping
  if (/€/.test(text)) return 'EUR';
  if (/£/.test(text)) return 'GBP';
  return 'USD';
}

const isBalance = (l: string) => /bal(ance)?\.?\b|running/.test(l);
export function detectMapping(headers: string[]): ColumnMapping | null {
  const h = headers.map((x) => ({ raw: x, l: String(x ?? '').trim().toLowerCase() })).filter((x) => x.l && !isBalance(x.l));
  const find = (...res: RegExp[]) => { for (const r of res) { const f = h.find((x) => r.test(x.l)); if (f) return f.raw; } return undefined; };
  const date = find(/^(transaction|trans\.?|txn)\s*date$/, /^post(ed|ing)?\s*date$/, /^date$/, /^value\s*(date|dt)$/, /date/);
  const description = find(/^description$/, /^narration$/, /^particulars$/, /^merchant$/, /^payee$/, /^details$/, /description|narration|particulars|merchant|payee|memo/);
  const amount = find(/^amount$/, /^amount\b/, /\bamount$/);
  const debit = find(/debit|withdrawal|money out|paid out|^dr\.?$/);
  const credit = find(/credit|deposit|money in|paid in|^cr\.?$/);
  if (!date || !description || !(amount || debit || credit)) return null;
  return { date, description, ...(amount ? { amount } : { debit, credit }) };
}

const SKIP_ROW = /^(beginning|opening|ending|closing) balance|^balance (brought|carried) forward|^total (debits|credits)/i;

export function parseCsv(text: string, override?: ColumnMapping, opts: { dateOrder?: DateOrder } = {}): ParseResult {
  const clean = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  const currency = detectCurrency(clean);
  const res = Papa.parse<string[]>(clean, { header: false, skipEmptyLines: 'greedy' });
  const rows = res.data.map((r) => r.map((c) => String(c ?? '').trim()));
  const base = { txns: [], skipped: 0, mostlyPositive: false, dateOrder: 'MDY' as DateOrder, dateAmbiguous: false, currency };
  if (!rows.length) return { ...base, headers: [], mapping: null, error: 'This file has no rows I can read.' };

  // Find the real header row (some banks put a summary block first).
  let hi = -1; let mapping: ColumnMapping | null = null;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const m = override ? (override.date && rows[i].includes(override.date) && rows[i].includes(override.description) ? override : null) : detectMapping(rows[i]);
    if (m) { hi = i; mapping = m; break; }
  }
  if (!mapping) {
    const headers = (rows.find((r) => r.filter(Boolean).length >= 3) ?? rows[0]).filter(Boolean);
    return { ...base, headers, mapping: null, error: "I couldn't find the column headers in this file. Pick the columns below." };
  }
  const headers = rows[hi];
  const col = (name?: string) => (name ? headers.indexOf(name) : -1);
  const [di, si, ai, dbi, cri] = [col(mapping.date), col(mapping.description), col(mapping.amount), col(mapping.debit), col(mapping.credit)];
  const body = rows.slice(hi + 1).filter((r) => r.length > 1);
  const detected = detectDateOrder(body.map((r) => r[di]));
  const dateOrder = opts.dateOrder ?? detected.order;

  const txns: RawTxn[] = [];
  let skipped = 0;
  for (const r of body) {
    const description = (r[si] ?? '').replace(/\s+/g, ' ').trim();
    if (SKIP_ROW.test(description)) continue;
    const date = parseDate(r[di], dateOrder);
    let amount: number | null = null;
    if (ai >= 0) amount = parseAmount(r[ai]);
    else {
      const d = dbi >= 0 ? parseAmount(r[dbi]) : null;
      const c = cri >= 0 ? parseAmount(r[cri]) : null;
      if (d != null || c != null) amount = Math.round(((c != null ? Math.abs(c) : 0) - (d != null ? Math.abs(d) : 0)) * 100) / 100;
    }
    if (!date || !description || amount == null || amount === 0) { skipped++; continue; }
    txns.push({ id: txns.length, date, description, amount });
  }
  const pos = txns.filter((t) => t.amount > 0).length;
  const mostlyPositive = ai >= 0 && txns.length > 0 && pos / txns.length > 0.7;
  const error = txns.length === 0 ? 'No valid rows were found. Check the column mapping.' : undefined;
  return { headers, mapping, txns, skipped, mostlyPositive, dateOrder, dateAmbiguous: !opts.dateOrder && detected.ambiguous, currency, error };
}

export const flipSigns = (txns: RawTxn[]): RawTxn[] => txns.map((t) => ({ ...t, amount: -t.amount }));
