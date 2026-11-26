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
    doc = await lib.getDocument({ data: data.slice(), password, isEvalSupported: false, verbosity: 0 }).promise;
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
  /** Which reader produced the rows. */
  strategy?: 'header' | 'header-free';
  /** Set when rows were accepted with only partial verification. */
  warning?: string;
}

export const UNREADABLE_PDF = "We couldn't read the table in this PDF. PDFs differ a lot between banks. Download the CSV from your bank instead, or try our sample.";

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
  // Same number of values as headers: pair them in order (values are often left-aligned and narrower).
  const tokens = lines[hi + 1].items.flatMap((it) => it.str.trim().split(/\s+/));
  if (tokens.length === heads.length) {
    tokens.forEach((t, i) => { const v = parseAmount(t); if (v != null) val[heads[i].s] = Math.abs(v); });
  } else for (const it of lines[hi + 1].items) {
    const c = it.x + it.w / 2;
    const h = heads.reduce((a, b) => (Math.abs(b.c - c) < Math.abs(a.c - c) ? b : a));
    const v = parseAmount(it.str);
    if (v != null) val[h.s] = Math.abs(v);
  }
  const get = (re: RegExp) => { const k = Object.keys(val).find((x) => re.test(x)); return k ? val[k] : NaN; };
  const s = { broughtForward: get(/brought/), drCount: get(/dr count/), crCount: get(/cr count/), totalDebits: get(/total debits/), totalCredits: get(/total credits/), closing: get(/closing/) };
  return Object.values(s).every((x) => Number.isFinite(x)) ? s : null;
}

interface ReadResult { rows: PdfTxn[]; summary: PdfSummary | null; layout: string; strategy: 'header' | 'header-free' }

/** Reader 1: a table with recognisable header words (date, details, debit, credit, balance). */
function readWithHeaders(pages: PdfItem[][], fallbackYear: number): ReadResult | null {
  const rows: PdfTxn[] = [];
  let summary: PdfSummary | null = null;
  let layout = '';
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
  return layout ? { rows, summary, layout, strategy: 'header' } : null;
}

// ---------------- Reader 2: header-free (only "Balance", or nothing, in the text layer) ----------------
const AMOUNT_TOKEN = /^(?:\d{1,3}(?:,\d{2,3})*|\d+)\.\d{2}(?:\s?(?:CR|DR))?$/i;
const BRANCH_REF = /\s*\d{6,}\s+AT\s+\d+\s*$/i;
const firstDate = (s: string) => { const tok = s.trim().split(/\s+/)[0] ?? ''; return parseDate(tok, 'DMY'); };
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Some statements print the first description line ("DEBIT ATMCard AMC", "INTEREST CREDIT", "WDL TFR") a few units
 * above or below the dates. Merge a dateless line within 4.5 units into the adjacent date line, so it is not
 * attached to the neighbouring row.
 */
function mergeNearDateLines(lines: Line[]): Line[] {
  const isDate = (l: Line) => !!firstDate(l.items[0].str);
  const out = lines.map((l) => ({ ...l, items: [...l.items] }));
  const gone = new Set<number>();
  out.forEach((l, i) => {
    if (!isDate(l)) return;
    for (const j of [i - 1, i + 1]) {
      const n = out[j];
      if (!n || gone.has(j) || isDate(n) || Math.abs(n.y - l.y) > 4.5 || n.items[0].x <= l.items[0].x + 6) continue;
      if (/^(statement summary|page no)/i.test(n.text.trim())) continue;
      l.items.push(...n.items); gone.add(j);
    }
    l.items.sort((a, b) => a.x - b.x); l.text = l.items.map((x) => x.str).join(' ');
  });
  return out.filter((_, i) => !gone.has(i));
}

/**
 * Pure function over text items: rows start at a line whose left-most item is a date at the table's left edge.
 * The right-most amount on the date line is the running balance; the other amount is the transaction.
 * Debit or credit comes from the balance chain, cross-checked by amount column positions and WDL/DEP TFR hints.
 */
export function readHeaderFree(pages: PdfItem[][]): ReadResult | null {
  type Raw = { date: string; amount: number | null; amountRight: number; balance: number | null; first: string; lines: Line[]; descLeft: number; amtLeft: number };
  const raws: Raw[] = [];
  let summary: PdfSummary | null = null;
  const descRights: number[] = [];
  for (const page of pages) {
    const lines = mergeNearDateLines(toLines(page));
    summary = summary ?? parseSummary(lines);
    const dateLines = lines.filter((l) => firstDate(l.items[0].str));
    if (!dateLines.length) continue;
    const leftEdge = Math.min(...dateLines.map((l) => l.items[0].x));
    let cur: Raw | null = null;
    for (const line of lines) {
      if (/^(statement summary|page no)/i.test(line.text.trim()) || /computer generated|please do not share/i.test(line.text)) { cur = null; continue; }
      const lead = line.items[0];
      const date = Math.abs(lead.x - leftEdge) <= 6 ? firstDate(lead.str) : null;
      if (date) {
        // skip the leading date item(s): transaction date and value date
        let k = 0;
        while (k < line.items.length && line.items[k].str.trim().split(/\s+/).every((t) => parseDate(t, 'DMY'))) k++;
        const rest = line.items.slice(k);
        const nums = rest.filter((it) => AMOUNT_TOKEN.test(it.str.trim()));
        const amtLeft = Math.min(...rest.filter((it) => AMOUNT_TOKEN.test(it.str.trim()) || it.str.trim() === '-').map((it) => it.x), Infinity);
        const desc = rest.filter((it) => it.x < amtLeft && !AMOUNT_TOKEN.test(it.str.trim()) && it.str.trim() !== '-');
        const bal = nums.length ? nums[nums.length - 1] : null;
        const amt = nums.length >= 2 ? nums[nums.length - 2] : null;
        const descLeft = desc.length ? desc[0].x : (rest[0]?.x ?? lead.x + 50);
        cur = {
          date, balance: bal ? Math.abs(parseAmount(bal.str)!) : null, amount: amt ? Math.abs(parseAmount(amt.str)!) : null, amountRight: amt ? amt.x + amt.w : 0,
          first: desc.map((d) => d.str).join(' ').trim(), lines: [], descLeft, amtLeft,
        };
        raws.push(cur);
        continue;
      }
      if (!cur) continue;
      const items = line.items.filter((it) => it.x >= cur!.descLeft - 6 && it.x < cur!.amtLeft);
      if (items.length) { const l = { ...line, items, text: items.map((i) => i.str).join(' ') }; cur.lines.push(l); descRights.push(Math.max(...items.map((i) => i.x + i.w))); }
    }
  }
  if (!raws.length) return null;
  const widest = descRights.length ? Math.max(...descRights) : Infinity;

  // Column clusters of the transaction amounts: right-most cluster = credit, the one before = debit.
  const rights = raws.filter((r) => r.amount != null).map((r) => r.amountRight).sort((a, b) => a - b);
  const split = rights.length ? (() => { let best = -1, gap = 0; for (let i = 1; i < rights.length; i++) if (rights[i] - rights[i - 1] > gap) { gap = rights[i] - rights[i - 1]; best = i; } return gap > 15 ? (rights[best - 1] + rights[best]) / 2 : null; })() : null;

  const rows: PdfTxn[] = [];
  let prev: number | null = summary?.broughtForward ?? null;
  for (const r of raws) {
    if (r.amount == null || r.balance == null) { prev = r.balance ?? prev; continue; }
    let isCredit: boolean;
    if (prev != null && Math.abs(r2(prev - r.amount) - r.balance) <= 0.01) isCredit = false;
    else if (prev != null && Math.abs(r2(prev + r.amount) - r.balance) <= 0.01) isCredit = true;
    else if (split != null) isCredit = r.amountRight > split;
    else isCredit = /^DEP TFR\b/i.test(r.first);
    // description: drop a bare WDL/DEP TFR first line, cut at the branch reference, join wrapped lines
    const parts: string[] = [];
    if (r.first && !/^(WDL|DEP) TFR$/i.test(r.first)) parts.push(r.first);
    let lastRight = 0;
    for (const l of r.lines) {
      let t = l.text.trim();
      const cut = BRANCH_REF.test(t);
      if (cut) t = t.replace(BRANCH_REF, '').trim();
      if (t) {
        const prevText = parts[parts.length - 1];
        const noSpace = prevText != null && (prevText.endsWith('/') || t.startsWith('/') || Math.abs(lastRight - widest) <= 2.5);
        if (prevText != null) parts[parts.length - 1] = prevText + (noSpace ? '' : ' ') + t; else parts.push(t);
        lastRight = Math.max(...l.items.map((i) => i.x + i.w));
      }
      if (cut) break;
    }
    rows.push({ date: r.date, details: parts.join(' ').trim(), debit: isCredit ? 0 : r.amount, credit: isCredit ? r.amount : 0, balance: r.balance });
    prev = r.balance;
  }
  return rows.length ? { rows, summary, layout: 'PDF statement (no header words)', strategy: 'header-free' } : null;
}

/** Validation shared by both readers: running-balance chain and statement summary. */
function finalize(res: ReadResult, currency: Currency): PdfStatement {
  const { summary, layout, strategy } = res;
  const valid = res.rows.filter((r) => r.date && (r.debit > 0 || r.credit > 0)).map((r) => ({ ...r, details: r.details.replace(/\s+/g, ' ') }));
  if (!valid.length) return { txns: [], rows: [], opening: null, closing: null, currency, layout, strategy, checks: { balance: null, summary: { found: !!summary, matches: false, problems: [] } }, error: UNREADABLE_PDF };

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
    txns, rows: valid, opening, closing, currency, layout, strategy,
    checks: { balance, summary: { found: !!summary, matches: !!summary && problems.length === 0, problems } },
  };
}

const validates = (s: PdfStatement) => !s.error && ((!!s.checks.balance && s.checks.balance.checked > 0 && s.checks.balance.ok === s.checks.balance.checked) || s.checks.summary.matches);

/**
 * Parse text-based bank statement pages. Strategy: header-based reader first, then the header-free reader;
 * accept the first that validates (balance chain or summary totals). A header-free result with at least 80% of
 * rows chaining is accepted with a warning; otherwise the PDF is reported as unreadable.
 */
export function parseStatementPages(pages: PdfItem[][]): PdfStatement {
  const allText = pages.flat().map((i) => i.str).join(' ');
  const currency = detectCurrency(allText);
  const empty = { txns: [], rows: [], opening: null, closing: null, currency, checks: { balance: null, summary: { found: false, matches: false, problems: [] } }, layout: 'PDF' };
  if (!pages.some((p) => p.length > 0)) return { ...empty, error: "This PDF looks like a scanned picture, so it can't be read here. Download the CSV or a text PDF from your bank." };
  const fallbackYear = Number(/\b(20\d{2})\b/.exec(allText)?.[1] ?? new Date().getFullYear());

  const a = readWithHeaders(pages, fallbackYear);
  const resA = a ? finalize(a, currency) : null;
  if (resA && validates(resA)) return resA;
  const b = readHeaderFree(pages);
  const resB = b ? finalize(b, currency) : null;
  if (resB && validates(resB)) return resB;
  const bal = resB?.checks.balance;
  if (resB && !resB.error && bal && bal.checked > 0 && bal.ok / bal.checked >= 0.8) {
    return { ...resB, warning: `We could only verify ${bal.ok} of ${bal.checked} rows. Check the totals before trusting the plan.` };
  }
  return { ...empty, layout: resA?.layout ?? resB?.layout ?? 'PDF', error: UNREADABLE_PDF };
}
