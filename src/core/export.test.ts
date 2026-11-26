import { describe, expect, it } from 'vitest';
import type { Txn } from './categories';
import { displayName } from './display';
import { buildExportCsv, exportFileName } from './exportCsv';
import { normalizeMerchant } from './merchant';
import { detectRecurring } from './recurring';

describe('displayName', () => {
  it.each([
    ['UPI CREDIT', 'UPI credit'],
    ['INTEREST CREDIT', 'Interest'],
    ['ATM WDL ATM', 'ATM cash withdrawal'],
    ['ATMCARD AMC', 'ATM card annual charge'],
    ['PVR CINEMAS (pvr)', 'PVR Cinemas'],
    ['VENKAT S (UPI P2P)', 'Venkat S'],
    ['STARBUCKS STORE SEATTLE', 'Starbucks Store Seattle'],
    ["TRADER JOE'S", "Trader Joe's"],
    ['CVS/PHARMACY', 'CVS/Pharmacy'],
    ['IRCTC', 'IRCTC'],
    ['NEFT CR-ACME TECH PVT LTD-SALARY', 'Acme Tech Pvt Ltd'],
    ['OPENAI LLC', 'OpenAI'],
    ['NETFLIX COM', 'Netflix'],
    ['NETFLIX.COM', 'Netflix'],
    ['BIGBASKET (bigbasket)', 'BigBasket'],
    ['ACME TECH PVT LTD', 'Acme Tech Pvt Ltd'],
    ['STRIPE INC', 'Stripe'],
  ])('%s -> %s', (m, d) => expect(displayName(m)).toBe(d));
  it('normaliser extracts the NEFT/IMPS/RTGS counterparty', () => {
    expect(normalizeMerchant('NEFT CR-ACME TECH PVT LTD-SALARY')).toBe('ACME TECH PVT LTD');
    expect(normalizeMerchant('IMPS/RTGS CR-RIVERSIDE FOODS-INV 22')).toBe('RIVERSIDE FOODS');
    expect(displayName(normalizeMerchant('NEFT CR-ACME TECH PVT LTD-SALARY'))).toBe('Acme Tech Pvt Ltd');
  });
});

const t = (id: number, date: string, merchant: string, amount: number, category: Txn['category'], description = merchant): Txn =>
  ({ id, date, merchant, amount, category, description, source: 'rules' });
const txns: Txn[] = [
  t(0, '2026-01-03', 'NETFLIX', -15.49, 'Subscriptions', 'NETFLIX.COM 866-579'),
  t(1, '2026-02-03', 'NETFLIX', -15.49, 'Subscriptions'),
  t(2, '2026-01-15', 'ACME PAYROLL', 3000, 'Income'),
  t(3, '2026-01-20', 'ZELLE TO MAYA R', -50, 'Transfers', 'ZELLE TO MAYA R 5551234567'),
  t(4, '2026-01-21', 'SMITH, JONES "DELI"', -1234.5, 'Dining', 'line1\nline2'),
];
const lines = (csv: string) => csv.slice(1).split('\r\n');

describe('export CSV', () => {
  const csv = buildExportCsv(txns, detectRecurring(txns), 'USD');
  it('starts with a UTF-8 BOM and uses CRLF', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.includes('\r\n')).toBe(true);
    expect(csv.replace(/\r\n/g, '').includes('\n')).toBe(false);
  });
  it('has the header in order and no original text by default', () => {
    expect(lines(csv)[0]).toBe('Date,Merchant,Category,Type,Amount,Currency,Recurring');
    expect(csv).not.toContain('5551234567');
    expect(csv).not.toContain('866-579');
  });
  it('signs amounts and sets Type per category', () => {
    const rows = lines(csv);
    expect(rows).toContain('2026-01-15,Acme Payroll,Income,Income,3000.00,USD,');
    expect(rows).toContain('2026-01-20,Zelle To Maya R,Transfers,Transfer,-50.00,USD,');
    expect(rows.find((r) => r.includes('Dining'))).toContain(',Dining,Expense,-1234.50,USD,');
  });
  it('flags recurring charges', () => {
    expect(lines(csv)).toContain('2026-01-03,Netflix,Subscriptions,Expense,-15.49,USD,Yes');
  });
  it('quotes commas, quotes and newlines; includes original text only when asked', () => {
    expect(csv).toContain('"Smith, Jones ""Deli"""');
    const withRaw = buildExportCsv(txns, [], 'INR', true);
    expect(lines(withRaw)[0]).toBe('Date,Merchant,Category,Type,Amount,Currency,Recurring,Original description');
    expect(withRaw).toContain('"line1\nline2"');
    expect(withRaw).toContain(',INR,');
  });
  it('names the file by date range', () => {
    expect(exportFileName(txns)).toBe('ledger-zero_2026-01-03_to_2026-02-03.csv');
  });
});
