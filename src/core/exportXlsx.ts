import type { Txn } from './categories';
import type { Currency } from './csv';
import { EXPORT_HEADER, exportRows, ORIGINAL_HEADER } from './exportCsv';
import type { Recurring } from './recurring';

const SYMBOL: Record<Currency, string> = { USD: '$', INR: '₹', EUR: '€', GBP: '£' };

/**
 * Builds the "Transactions" sheet in the browser. exceljs is loaded on demand (dynamic import) and makes no
 * network calls. Dates are real date cells, amounts real numbers, text cells plain strings (never formulas).
 */
export async function buildXlsx(txns: Txn[], recurring: Recurring[], currency: Currency, includeOriginal = false): Promise<Uint8Array> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Ledger Zero';
  const ws = wb.addWorksheet('Transactions', { views: [{ state: 'frozen', ySplit: 1 }] });
  const rows = exportRows(txns, recurring);
  const header = [...EXPORT_HEADER, ...(includeOriginal ? [ORIGINAL_HEADER] : [])];
  const longest = Math.max(8, ...rows.map((r) => r.merchant.length));
  const widths = [13, Math.min(40, longest + 2), 15, 10, 16, 10, 11, ...(includeOriginal ? [60] : [])];
  ws.columns = header.map((h, i) => ({ header: h, key: h, width: widths[i] }));
  ws.getRow(1).font = { bold: true };

  for (const r of rows) {
    const [y, m, d] = r.date.split('-').map(Number);
    ws.addRow([
      new Date(Date.UTC(y, m - 1, d)), r.merchant, r.category, r.type, r.amount, currency, r.recurring ? 'Yes' : '',
      ...(includeOriginal ? [r.description] : []),
    ]);
  }
  ws.getColumn(1).numFmt = 'dd-mmm-yyyy';
  const sym = SYMBOL[currency];
  ws.getColumn(5).numFmt = `"${sym}"#,##0.00;-"${sym}"#,##0.00`;
  ws.getColumn(1).alignment = { horizontal: 'left' };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: header.length } };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
