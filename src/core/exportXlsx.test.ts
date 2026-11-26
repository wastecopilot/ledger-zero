import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { Txn } from './categories';
import { buildExportCsv, exportFileName } from './exportCsv';
import { buildXlsx } from './exportXlsx';
import { detectRecurring } from './recurring';

const t = (id: number, date: string, merchant: string, amount: number, category: Txn['category'], description = merchant): Txn =>
  ({ id, date, merchant, amount, category, description, source: 'rules' });
const txns: Txn[] = [
  t(0, '2026-09-20', 'PVR CINEMAS (pvr)', -485, 'Entertainment', 'WDL TFR UPI/DR/842873467889/PVR CINEMAS'),
  t(1, '2026-09-21', '=SUM(A1:A2)', -12.5, 'Other'),
  t(2, '2026-10-01', 'ACME PAYROLL', 104733.6, 'Income'),
];

async function load(bytes: Uint8Array) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return wb.getWorksheet('Transactions')!;
}

describe('Excel export', () => {
  it('has real date cells, numeric amounts, bold frozen filtered header and plain-text cells', async () => {
    const ws = await load(await buildXlsx(txns, detectRecurring(txns), 'INR'));
    expect(ws.getRow(1).values).toEqual([undefined, 'Date', 'Merchant', 'Category', 'Type', 'Amount', 'Currency', 'Recurring']);
    expect(ws.getRow(1).font?.bold).toBe(true);
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(ws.autoFilter).toBeTruthy();
    const r2 = ws.getRow(2);
    expect(r2.getCell(1).value).toBeInstanceOf(Date);
    expect((r2.getCell(1).value as Date).toISOString().slice(0, 10)).toBe('2026-09-20');
    expect(r2.getCell(1).numFmt).toBe('dd-mmm-yyyy');
    expect(r2.getCell(2).value).toBe('PVR Cinemas');
    expect(typeof r2.getCell(5).value).toBe('number');
    expect(r2.getCell(5).value).toBe(-485);
    expect(r2.getCell(5).numFmt).toContain('₹');
    expect(ws.getRow(4).getCell(5).value).toBe(104733.6);
    const formulaCell = ws.getRow(3).getCell(2);
    expect(typeof formulaCell.value).toBe('string'); // stored as text, never as a formula
    expect(formulaCell.formula).toBeUndefined();
    expect(ws.columnCount).toBe(7); // no original bank text by default
    expect(ws.getColumn(2).width).toBeLessThanOrEqual(40);
  });
  it('adds the original bank text only when asked', async () => {
    const ws = await load(await buildXlsx(txns, [], 'USD', true));
    expect(ws.getRow(1).getCell(8).value).toBe('Original description');
    expect(ws.getRow(2).getCell(8).value).toContain('UPI/DR');
  });
  it('CSV keeps the current format and file names use the date range', () => {
    const csv = buildExportCsv(txns, [], 'INR');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split('\r\n')[0]).toBe('Date,Merchant,Category,Type,Amount,Currency,Recurring');
    expect(exportFileName(txns)).toBe('ledger-zero_2026-09-20_to_2026-10-01.csv');
    expect(exportFileName(txns, 'xlsx')).toBe('ledger-zero_2026-09-20_to_2026-10-01.xlsx');
  });
});
