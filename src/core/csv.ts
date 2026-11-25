import Papa from 'papaparse';
import type { RawTxn } from './categories';

export interface ColumnMapping { date: string; description: string; amount?: string; debit?: string; credit?: string }
export interface ParseResult {
  headers: string[];
  mapping: ColumnMapping | null;
  txns: RawTxn[];
  skipped: number;
  /** Most amounts are positive: the file probably lists spending as positive numbers. */
  mostlyPositive: boolean;
  error?: string;
}

export function parseAmount(input: string | undefined | null): number | null {
  if (input == null) return null;
  let t = String(input).trim();
  if (!t) return null;
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  if (/DR$/i.test(t)) { neg = true; t = t.replace(/DR$/i, ''); }
  t = t.replace(/CR$/i, '').replace(/[$£€,\s]/g, '');
  if (t.startsWith('-')) { neg = true; t = t.slice(1); }
  else if (t.startsWith('+')) t = t.slice(1);
  if (t.endsWith('-')) { neg = true; t = t.slice(0, -1); }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const v = parseFloat(t);
  return neg ? -v : v;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function parseDate(input: string | undefined | null): string | null {
  if (!input) return null;
  const t = input.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t))) { mo = +m[1]; d = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else if (/[a-z]/i.test(t)) {
    const dt = new Date(t);
    if (isNaN(dt.getTime())) return null;
    y = dt.getFullYear(); mo = dt.getMonth() + 1; d = dt.getDate();
  } else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

export function detectMapping(headers: string[]): ColumnMapping | null {
  const h = headers.map((x) => ({ raw: x, l: x.trim().toLowerCase() }));
  const find = (...res: RegExp[]) => { for (const r of res) { const f = h.find((x) => r.test(x.l)); if (f) return f.raw; } return undefined; };
  const date = find(/^posted?\s*date$/, /^post(ing)?\s*date$/, /^(transaction|trans\.?)\s*date$/, /^date$/, /date/);
  const description = find(/^description$/, /^merchant$/, /^details$/, /^payee$/, /description|merchant|details|payee|memo|name/);
  const amount = find(/^amount$/, /amount/);
  const debit = find(/debit|withdrawal|money out|paid out/);
  const credit = find(/credit|deposit|money in|paid in/);
  if (!date || !description || !(amount || debit || credit)) return null;
  return { date, description, ...(amount ? { amount } : { debit, credit }) };
}

export function parseCsv(text: string, override?: ColumnMapping): ParseResult {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, '').trim(), { header: true, skipEmptyLines: 'greedy' });
  const headers = (res.meta.fields ?? []).map((f) => f.trim());
  if (!headers.length || !res.data.length) return { headers, mapping: null, txns: [], skipped: 0, mostlyPositive: false, error: 'This file has no rows I can read.' };
  const mapping = override ?? detectMapping(headers);
  if (!mapping) return { headers, mapping: null, txns: [], skipped: 0, mostlyPositive: false };
  const txns: RawTxn[] = [];
  let skipped = 0;
  for (const row of res.data) {
    const date = parseDate(row[mapping.date]);
    const description = (row[mapping.description] ?? '').trim();
    let amount: number | null = null;
    if (mapping.amount) amount = parseAmount(row[mapping.amount]);
    else {
      const d = mapping.debit ? parseAmount(row[mapping.debit]) : null;
      const c = mapping.credit ? parseAmount(row[mapping.credit]) : null;
      if (d != null || c != null) amount = (c != null ? Math.abs(c) : 0) - (d != null ? Math.abs(d) : 0);
    }
    if (!date || !description || amount == null || amount === 0) { skipped++; continue; }
    txns.push({ id: txns.length, date, description, amount });
  }
  const pos = txns.filter((t) => t.amount > 0).length;
  const mostlyPositive = !!mapping.amount && txns.length > 0 && pos / txns.length > 0.7;
  const error = txns.length === 0 ? 'No valid rows were found. Check the column mapping.' : undefined;
  return { headers, mapping, txns, skipped, mostlyPositive, error };
}

export const flipSigns = (txns: RawTxn[]): RawTxn[] => txns.map((t) => ({ ...t, amount: -t.amount }));
