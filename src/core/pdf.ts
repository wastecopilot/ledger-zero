import type { RawTxn } from './categories';
import { detectCurrency, parseAmount, parseDate, type Currency } from './csv';

/** A positioned text item from a PDF page (x = left edge, y = baseline, w = width). */
export interface PdfItem { str: string; x: number; y: number; w: number }

// ---------- loading (pdf.js is passed in, so the browser and Node tests share this code) ----------
interface PdfDoc { numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>; destroy?: () => Promise<void> }
export interface PdfLib { getDocument(src: Record<string, unknown>): { promise: Promise<PdfDoc> } }

export class PdfPasswordError extends Error {
  constructor(public reason: 'need' | 'wrong') { super(reason === 'need' ? 'Password required' : 'Wrong password'); this.name = 'PdfPasswordError'; }
}

/** Opens a PDF and extracts positioned text. Throws PdfPasswordError when a (correct) password is needed. */
export async function openPdfWith(lib: PdfLib, data: Uint8Array, password?: string): Promise<PdfItem[][]> {
  let doc: PdfDoc;
  try {
    doc = await lib.getDocument({ data: data.slice(), password, isEvalSupported: false }).promise;
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err?.name === 'PasswordException') throw new PdfPasswordError(err.code === 2 ? 'wrong' : 'need');
    throw e;
  }
  const pages: PdfItem[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push((tc.items as { str?: string; transform?: number[]; width?: number }[])
      .filter((it) => typeof it.str === 'string' && it.str.trim() && it.transform)
      .map((it) => ({ str: it.str!.trim(), x: it.transform![4], y: it.transform![5], w: it.width ?? 0 })));
  }
  await doc.destroy?.();
  return pages;
}

// ---------- statement parsing ----------
type ColKind = 'date' | 'date2' | 'desc' | 'ref' | 'debit' | 'credit' | 'balance';
interface Col { kind: ColKind; left: number; right: number }
interface Line { y: number; items: PdfItem[]; text: string }

export interface PdfTxn { date: string; details: string; debit: number; credit: number; balance: number | null }
export interface PdfSummary { broughtForward: number; drCount: number; crCount: number; totalDebits: number; totalCredits: number; closing: number }
export interface PdfChecks {
  balance: { checked: number; ok: number; firstMismatch?: string } | null;
  summary: { found: boolean; matches: boolean; problems: string[] };
}
export interface PdfStatement {
  txns: RawTxn[]; rows: PdfTxn[]; opening: number | null; closing: number | null;
  currency: Currency; checks: PdfChecks; layout: string; error?: string;
}

function toLines(items: PdfItem[]): Line[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const it of sorted) {
    const l = lines[lines.length - 1];
    if (l && Math.abs(l.y - it.y) <= 2.5) l.items.push(it);
    else lines.push({ y: it.y, items: [it], text: '' });
  }
  for (const l of lines) { l.items.sort((a, b) => a.x - b.x); l.text = l.items.map((i) => i.str).join(' '); }
  return lines;
}

function headerCols(line: Line): Col[] | null {
  const cols: Col[] = [];
  for (const it of line.items) {
    const s = it.str.toLowerCase().replace(/[₹()]/g, '').trim();
    let kind: ColKind | null = null;
    if (/^(value date|post date|posting date|txn date|transaction date|date|value dt)$/.test(s)) kind = cols.some((c) => c.kind === 'date') ? 'date2' : 'date';
    else if (/^(details|description|narration|particulars)$/.test(s)) kind = 'desc';
    else if (/ref|cheque|chq/.test(s)) kind = 'ref';
    else if (/^(debit|withdrawals?|dr)$/.test(s)) kind = 'debit';
    else if (/^(credit|deposits?|cr)$/.test(s)) kind = 'credit';
    else if (/balance/.test(s)) kind = 'balance';
    if (kind) cols.push({ kind, left: it.x, right: it.x + it.w });
  }
  const has = (k: ColKind) => cols.some((c) => c.kind === k);
  return has('date') && has('desc') && (has('debit') || has('credit')) ? cols.sort((a, b) => a.left - b.left) : null;
}

const AMOUNT_COLS: ColKind[] = ['debit', 'credit', 'balance'];
function cellsOf(line: Line, cols: Col[]): Partial<Record<ColKind, string>> {
  const out: Partial<Record<ColKind, string>> = {};
  const textCols = cols.filter((c) => !AMOUNT_COLS.includes(c.kind));
  for (const it of line.items) {
    const right = it.x + it.w;
    // amounts are right-aligned: match by right edge
    const amt = cols.filter((c) => AMOUNT_COLS.includes(c.kind)).find((c) => Math.abs(c.right - right) <= 8);
    const col = amt ?? textCols.find((c) => c.right + 4 >= it.x) ?? textCols[textCols.length - 1];
    out[col.kind] = out[col.kind] ? `${out[col.kind]} ${it.str}` : it.str;
  }
  return out;
}

const IGNORE = /^page no|brought forward|closing balance|total (debits|credits)|dr count|computer generated|^•|please do not share/i;
const SHORT_DATE = /^(\d{1,2})\s+([A-Za-z]{3})$/;
const amountOf = (s?: string) => { const v = parseAmount(s); return v == null ? 0 : Math.abs(v); };

function parseSummary(lines: Line[]): PdfSummary | null {
  const hi = lines.findIndex((l) => /dr count/i.test(l.text) && /cr count/i.test(l.text));
  if (hi < 0 || !lines[hi + 1]) return null;
  const heads = lines[hi].items.map((it) => ({ s: it.str.toLowerCase(), c: it.x + it.w / 2 }));
  const val: Record<string, number> = {};
  for (const it of lines[hi + 1].items) {
    const c = it.x + it.w / 2;
    const h = heads.reduce((a, b) => (Math.abs(b.c - c) < Math.abs(a.c - c) ? b : a));
    const v = parseAmount(it.str);
    if (v != null) val[h.s] = Math.abs(v);
  }
  const get = (re: RegExp) => { const k = Object.keys(val).find((x) => re.test(x)); return k ? val[k] : NaN; };
  const s = { broughtForward: get(/brought/), drCount: get(/dr count/), crCount: get(/cr count/), totalDebits: get(/total debits/), totalCredits: get(/total credits/), closing: get(/closing/) };
  return Object.values(s).every((x) => Number.isFinite(x)) ? s : null;
}

/** Parse text-based bank statement pages (SBI app and classic layouts and similar tables). */
export function parseStatementPages(pages: PdfItem[][]): PdfStatement {
  const allText = pages.flat().map((i) => i.str).join(' ');
  const currency = detectCurrency(allText);
  const empty = { txns: [], rows: [], opening: null, closing: null, currency, checks: { balance: null, summary: { found: false, matches: false, problems: [] } }, layout: 'PDF' };
  if (!pages.some((p) => p.length > 0)) return { ...empty, error: "This PDF looks like a scanned picture, so it can't be read here. Download the CSV or a text PDF from your bank." };

  const rows: PdfTxn[] = [];
  let summary: PdfSummary | null = null;
  let layout = '';
  const fallbackYear = Number(/\b(20\d{2})\b/.exec(allText)?.[1] ?? new Date().getFullYear());
  for (const page of pages) {
    const lines = toLines(page);
    summary = summary ?? parseSummary(lines);
    const hIdx = lines.findIndex((l) => headerCols(l));
    if (hIdx < 0) continue;
    const cols = headerCols(lines[hIdx])!;
    layout = layout || (cols.some((c) => c.kind === 'date2') ? 'PDF table (two date columns)' : 'PDF table');
    let cur: (PdfTxn & { partial?: { d: number; m: number } }) | null = null;
    const finish = () => {
      if (!cur) return;
      if (cur.partial) cur.date = `${fallbackYear}-${String(cur.partial.m).padStart(2, '0')}-${String(cur.partial.d).padStart(2, '0')}`;
      delete cur.partial; rows.push(cur); cur = null;
    };
    for (const line of lines.slice(hIdx + 1)) {
      if (/statement summary/i.test(line.text)) break;
      if (IGNORE.test(line.text)) continue;
      const c = cellsOf(line, cols);
      const dc = (c.date ?? '').trim();
      const sm = SHORT_DATE.exec(dc);
      const full = sm ? null : parseDate(dc, 'DMY');
      if (full || sm) {
        finish();
        const debit = amountOf(c.debit), credit = amountOf(c.credit);
        const bal = parseAmount(c.balance);
        cur = { date: full ?? '', details: (c.desc ?? '').trim(), debit, credit, balance: bal == null ? null : Math.abs(bal) };
        if (sm) { const m = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(sm[2].toLowerCase()) + 1; cur.partial = { d: +sm[1], m }; }
        continue;
      }
      if (!cur) continue; // header continuation ("Cheque No") or banner rows
      if (cur.partial && /^\d{4}\b/.test(dc)) {
        const y = +dc.slice(0, 4);
        cur.date = `${y}-${String(cur.partial.m).padStart(2, '0')}-${String(cur.partial.d).padStart(2, '0')}`; delete cur.partial;
      }
      if (c.desc) cur.details = `${cur.details} ${c.desc}`.trim();
    }
    finish();
  }
  if (!layout) return { ...empty, error: "I couldn't recognise the table layout in this PDF. Try downloading the CSV statement from your bank instead." };

  const valid = rows.filter((r) => r.date && (r.debit > 0 || r.credit > 0)).map((r) => ({ ...r, details: r.details.replace(/\s+/g, ' ') }));
  if (!valid.length) return { ...empty, layout, error: "I found a table but no transactions in it. Try the bank's CSV statement instead." };

  // (a) running-balance check
  let balance: PdfChecks['balance'] = null;
  const withBal = valid.filter((r) => r.balance != null);
  const first = valid[0];
  const opening = summary?.broughtForward ?? (first.balance != null ? Math.round((first.balance + first.debit - first.credit) * 100) / 100 : null);
  if (withBal.length === valid.length) {
    let ok = 0, checked = 0, firstMismatch: string | undefined;
    let prev = opening;
    valid.forEach((r, i) => {
      if (prev != null) {
        checked++;
        const exp = Math.round((prev - r.debit + r.credit) * 100) / 100;
        if (Math.abs(exp - r.balance!) <= 0.01) ok++;
        else if (!firstMismatch) firstMismatch = `Row ${i + 1} (${r.date}): expected balance ${exp.toFixed(2)}, statement shows ${r.balance!.toFixed(2)}`;
      }
      prev = r.balance;
    });
    balance = { checked, ok, firstMismatch };
  }
  const closing = valid[valid.length - 1].balance;

  // (b) statement summary check
  const debits = valid.filter((r) => r.debit > 0), credits = valid.filter((r) => r.credit > 0);
  const sum = (a: PdfTxn[], k: 'debit' | 'credit') => Math.round(a.reduce((s, r) => s + r[k], 0) * 100) / 100;
  const problems: string[] = [];
  if (summary) {
    if (summary.drCount !== debits.length) problems.push(`Debit count: statement ${summary.drCount}, parsed ${debits.length}`);
    if (summary.crCount !== credits.length) problems.push(`Credit count: statement ${summary.crCount}, parsed ${credits.length}`);
    if (Math.abs(summary.totalDebits - sum(debits, 'debit')) > 0.01) problems.push(`Total debits: statement ${summary.totalDebits.toFixed(2)}, parsed ${sum(debits, 'debit').toFixed(2)}`);
    if (Math.abs(summary.totalCredits - sum(credits, 'credit')) > 0.01) problems.push(`Total credits: statement ${summary.totalCredits.toFixed(2)}, parsed ${sum(credits, 'credit').toFixed(2)}`);
    if (closing != null && Math.abs(summary.closing - closing) > 0.01) problems.push(`Closing balance: statement ${summary.closing.toFixed(2)}, parsed ${closing.toFixed(2)}`);
  }
  const txns: RawTxn[] = valid.map((r, id) => ({ id, date: r.date, description: r.details, amount: Math.round((r.credit - r.debit) * 100) / 100 }));
  return {
    txns, rows: valid, opening, closing, currency, layout,
    checks: { balance, summary: { found: !!summary, matches: !!summary && problems.length === 0, problems } },
  };
}
