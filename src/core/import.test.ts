import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// Node (Vitest) uses the legacy pdf.js build; the browser uses the main build with a Vite worker.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseAmount, parseCsv } from './csv';
import { normalizeMerchant } from './merchant';
import { openPdfWith, parseStatementPages, PdfPasswordError, type PdfLib } from './pdf';
import { ruleCategory } from './rules';

const fx = (f: string) => resolve(process.cwd(), 'test-fixtures', f);
const text = (f: string) => readFileSync(fx(f), 'utf-8');
const bytes = (f: string) => new Uint8Array(readFileSync(fx(f)));
const lib = pdfjs as unknown as PdfLib;
const r2 = (n: number) => Math.round(n * 100) / 100;
const totals = (t: { amount: number }[]) => ({
  spend: r2(-t.filter((x) => x.amount < 0).reduce((a, x) => a + x.amount, 0)),
  income: r2(t.filter((x) => x.amount > 0).reduce((a, x) => a + x.amount, 0)),
});
const expected = JSON.parse(text('test-bank-expected.json'));

describe('CSV layouts', () => {
  it('single Amount column with extra Type/Balance columns', () => {
    const r = parseCsv(text('test-amount-column-style.csv'));
    expect(r.txns).toHaveLength(184);
    expect(totals(r.txns)).toEqual({ spend: 11878.21, income: 12184.78 });
  });
  it('summary block before the real header', () => {
    const r = parseCsv(text('test-summary-block-style.csv'));
    expect(r.txns).toHaveLength(184);
    expect(totals(r.txns)).toEqual({ spend: 11878.21, income: 12184.78 });
  });
  it('card export with separate Debit/Credit columns', () => {
    const r = parseCsv(text('test-card-debit-credit-style.csv'));
    expect(r.txns.filter((t) => t.amount < 0)).toHaveLength(162);
    expect(r.txns.filter((t) => t.amount > 0)).toHaveLength(3);
    expect(r.txns[0].date).toBe('2026-09-01');
  });
  it('Withdrawal/Deposit columns, DD/MM/YY detected as day-first', () => {
    const r = parseCsv(text('test-withdrawal-deposit-dmy-style.csv'));
    expect(r.dateOrder).toBe('DMY');
    expect(r.txns).toHaveLength(184);
    expect(totals(r.txns)).toEqual({ spend: 11878.21, income: 12184.78 });
    expect(r.txns[0].date).toBe('2026-09-01');
  });
  it('original sample-style test statement', () => {
    expect(parseCsv(text('ledger-zero-test-statement.csv')).txns.length).toBeGreaterThan(100);
  });
  it('handles BOM, CRLF, Indian grouping and no-header files', () => {
    expect(parseAmount('1,04,733.60')).toBe(104733.6);
    expect(parseAmount('₹1,19,747.40CR')).toBe(119747.4);
    const r = parseCsv('﻿Date,Description,Amount\r\n01/05/2026,"COFFEE, LARGE","-4.50"\r\n');
    expect(r.txns[0]).toMatchObject({ description: 'COFFEE, LARGE', amount: -4.5 });
    const bad = parseCsv('foo,bar,baz\n1,2,3');
    expect(bad.mapping).toBeNull();
    expect(bad.error).toMatch(/column headers/);
  });
});

async function checkBankPdf(file: string, password?: string) {
  const s = parseStatementPages(await openPdfWith(lib, bytes(file), password));
  expect(s.error).toBeUndefined();
  const deb = s.rows.filter((r) => r.debit > 0), cre = s.rows.filter((r) => r.credit > 0);
  expect(s.txns).toHaveLength(expected.transactions);
  expect(deb).toHaveLength(expected.debit_count);
  expect(cre).toHaveLength(expected.credit_count);
  expect(r2(deb.reduce((a, r) => a + r.debit, 0))).toBe(expected.total_debits);
  expect(r2(cre.reduce((a, r) => a + r.credit, 0))).toBe(expected.total_credits);
  expect(s.opening).toBe(expected.opening);
  expect(s.closing).toBe(expected.closing);
  expect(s.currency).toBe('INR');
  return s;
}

describe('PDF statements', () => {
  it('app-style open PDF passes both validation checks', async () => {
    const s = await checkBankPdf('test-bank-app-style-open.pdf');
    expect(s.checks.balance).toMatchObject({ checked: 42, ok: 42 });
    expect(s.checks.summary).toMatchObject({ found: true, matches: true });
    expect(s.txns.every((t) => /^2026-(09|10)-\d\d$/.test(t.date))).toBe(true);
  });
  it('app-style protected PDF opens with the password', async () => { await checkBankPdf('test-bank-app-style-protected.pdf', 'test1234'); });
  it('classic-style protected PDF ("5 Sep" + wrapped year)', async () => {
    const s = await checkBankPdf('test-bank-classic-style-protected.pdf', 'test1234');
    expect(s.checks.balance?.ok).toBe(s.checks.balance?.checked);
  });
  it('protected PDFs fail cleanly without or with a wrong password', async () => {
    await expect(openPdfWith(lib, bytes('test-bank-app-style-protected.pdf'))).rejects.toMatchObject({ reason: 'need' });
    await expect(openPdfWith(lib, bytes('test-bank-classic-style-protected.pdf'), 'nope')).rejects.toBeInstanceOf(PdfPasswordError);
  });
  it('reports a scanned (no text) PDF', () => {
    expect(parseStatementPages([[], []]).error).toMatch(/scanned picture/);
  });
});

describe('UPI normalizer', () => {
  const cases: [string, string, string][] = [
    ['WDL TFR UPI/DR/842873467889/PVR CINEMAS/ICIC/pvr@icici/Tickets 0012345678901 AT 01234 SAMPLEPURA', 'PVR CINEMAS (pvr)', 'Entertainment'],
    ['WDL TFR UPI/DR/224042962008/SWIGGY/YESB/swiggy@yesb/ Order 0012345678901 AT 01234 SAMPLEPURA', 'SWIGGY (swiggy)', 'Dining'],
    ['WDL TFR UPI/DR/999250563421/VENKAT S/CNRB/7994527627@ybl/UPI 0012345678901 AT 01234 SAMPLEPURA', 'VENKAT S (UPI P2P)', 'Transfers'],
    ['WDL TFR UPI/DR/824646924699/RAPIDO/ICIC/rapido@icici/Ride 0012345678901 AT 01234 SAMPLEPURA', 'RAPIDO (rapido)', 'Transport'],
    ['WDL TFR UPI/DR/098409564229/APOLLO PHARMACY/HDFC/apollo@hdfcbank/Medicine 0012345678901 AT 01234 SAMPLEPURA', 'APOLLO PHARMACY (apollo)', 'Health'],
    ['WDL TFR UPI/DR/566658120567/MORE RETAIL/HDFC/more.63132@hdfc/curd 0012345678901 AT 01234 SAMPLEPURA', 'MORE RETAIL (more)', 'Groceries'],
    ['DEBIT ATMCard AMC 412345*1234', 'ATMCARD AMC', 'Fees'],
  ];
  it.each(cases)('%s', (desc, merchant, cat) => {
    const m = normalizeMerchant(desc);
    expect(m).toBe(merchant);
    if (cat) expect(ruleCategory(m, -100)).toBe(cat);
  });
  it('sorts the whole bank PDF fixture: credits are income, P2P are transfers', async () => {
    const s = parseStatementPages(await openPdfWith(lib, bytes('test-bank-app-style-open.pdf')));
    const cats = s.txns.map((t) => ruleCategory(normalizeMerchant(t.description), t.amount));
    expect(cats.filter((c) => c === 'Transfers').length).toBeGreaterThan(0);
    expect(s.txns.filter((t) => t.amount > 0).every((t) => ['Income', 'Transfers'].includes(ruleCategory(normalizeMerchant(t.description), t.amount)!))).toBe(true);
  });
});
