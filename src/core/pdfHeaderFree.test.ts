import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { openPdfWith, parseStatementPages, PdfPasswordError, readHeaderFree, UNREADABLE_PDF, type PdfLib } from './pdf';

const dir = resolve(process.cwd(), 'test-fixtures', 'pdf-layout-fixture');
const bytes = (f: string) => new Uint8Array(readFileSync(resolve(dir, f)));
const exp = JSON.parse(readFileSync(resolve(dir, 'test-bank-summary-expected.json'), 'utf-8')) as {
  password: string; broughtForward: string; debitCount: number; creditCount: number; totalDebits: string; totalCredits: string; closingBalance: string;
  rows: { date: string; debit: string | null; credit: string | null; balance: string; narration: string | null }[];
};
const lib = pdfjs as unknown as PdfLib;
const num = (s: string | null) => (s == null ? 0 : Number(s));
const iso = (dmy: string) => { const [d, m, y] = dmy.split('/'); return `${y}-${m}-${d}`; };
const nospace = (s: string) => s.replace(/\s+/g, '');

function checkAgainstExpected(s: ReturnType<typeof parseStatementPages>) {
  expect(s.error).toBeUndefined();
  expect(s.strategy).toBe('header-free');
  expect(s.rows).toHaveLength(exp.rows.length);
  s.rows.forEach((r, i) => {
    const e = exp.rows[i];
    expect(r.date).toBe(iso(e.date));
    expect(r.debit).toBe(num(e.debit));
    expect(r.credit).toBe(num(e.credit));
    expect(r.balance).toBe(Number(e.balance));
    expect(nospace(r.details)).toBe(nospace(e.narration ?? '')); // every row, including single-line rows
  });
  expect(s.opening).toBe(Number(exp.broughtForward));
  expect(s.closing).toBe(Number(exp.closingBalance));
  expect(s.rows.filter((r) => r.debit > 0)).toHaveLength(exp.debitCount);
  expect(s.rows.filter((r) => r.credit > 0)).toHaveLength(exp.creditCount);
  expect(s.checks.balance).toMatchObject({ checked: exp.rows.length, ok: exp.rows.length });
  expect(s.checks.summary).toMatchObject({ found: true, matches: true });
  expect(s.currency).toBe('INR');
}

describe('header-free PDF reader (no header words in the text layer)', () => {
  it('reads the open summary-style statement exactly', async () => {
    checkAgainstExpected(parseStatementPages(await openPdfWith(lib, bytes('test-bank-summary-style-open.pdf'))));
  });
  it('protected file needs the password (modal path), then reads the same', async () => {
    await expect(openPdfWith(lib, bytes('test-bank-summary-style-protected.pdf'))).rejects.toBeInstanceOf(PdfPasswordError);
    await expect(openPdfWith(lib, bytes('test-bank-summary-style-protected.pdf'), 'wrong')).rejects.toMatchObject({ reason: 'wrong' });
    checkAgainstExpected(parseStatementPages(await openPdfWith(lib, bytes('test-bank-summary-style-protected.pdf'), exp.password)));
  });
  it('is a pure function over text items', () => {
    const it = (str: string, x: number, y: number, w = 30) => ({ str, x, y, w });
    const page = [
      it('Balance', 514, 334),
      it('05/10/2026', 27, 305), it('05/10/2026', 82, 305), it('WDL TFR', 138, 305), it('-', 304, 305, 3), it('20.00', 363, 305, 20), it('-', 455, 305, 3), it('1,23,436.70', 509, 305, 42),
      it('UPI/DR/1/SHOP', 138, 295), it('0016975113994 AT 00000', 138, 285), it('SAMPLE BRANCH', 138, 275),
      it('06/10/2026', 27, 255), it('06/10/2026', 82, 255), it('INTEREST CREDIT', 138, 255), it('-', 304, 255, 3), it('-', 380, 255, 3), it('411.00', 434, 255, 24), it('1,23,847.70', 509, 255, 42),
    ];
    const r = readHeaderFree([page])!;
    expect(r.rows.map((x) => [x.date, x.debit, x.credit, x.balance, x.details])).toEqual([
      ['2026-10-05', 20, 0, 123436.7, 'UPI/DR/1/SHOP'],
      ['2026-10-06', 0, 411, 123847.7, 'INTEREST CREDIT'],
    ]);
  });
  it('keeps a first description line printed slightly off the date line on its own row', () => {
    const it = (str: string, x: number, y: number, w = 30) => ({ str, x, y, w });
    const page = [
      it('12/10/2026', 27, 405), it('12/10/2026', 82, 405), it('35.00', 363, 405, 20), it('78,029.70', 515, 405, 36),
      it('WDL TFR', 138, 408.5), it('UPI/DR/1/SHOP', 138, 395), it('0016975113994 AT 00000', 138, 385),
      it('13/10/2026', 27, 355), it('13/10/2026', 82, 355), it('236.00', 359, 355, 24), it('77,793.70', 515, 355, 36),
      it('DEBIT ATMCard AMC', 138, 358.5, 80), it('400000*0000', 138, 345, 48),
      it('18/10/2026', 27, 305), it('18/10/2026', 82, 305), it('411.00', 434, 305, 24), it('78,204.70', 515, 305, 36),
      it('INTEREST CREDIT', 138, 301.5, 72),
      it('19/10/2026', 27, 285), it('19/10/2026', 82, 285), it('12.00', 363, 285, 20), it('78,192.70', 515, 285, 36),
      it('WDL TFR', 138, 288.5), it('UPI/DR/2/CAFE', 138, 275),
    ];
    const rows = readHeaderFree([page])!.rows;
    expect(rows.map((r) => r.details)).toEqual(['UPI/DR/1/SHOP', 'DEBIT ATMCard AMC 400000*0000', 'INTEREST CREDIT', 'UPI/DR/2/CAFE']);
    expect(rows.map((r) => [r.debit, r.credit])).toEqual([[35, 0], [236, 0], [0, 411], [12, 0]]);
  });
  it('reports an unreadable layout with the friendly message', () => {
    expect(parseStatementPages([[{ str: 'Hello', x: 10, y: 10, w: 20 }]]).error).toBe(UNREADABLE_PDF);
  });
});
