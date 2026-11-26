import type { Txn } from './categories';
import type { Currency } from './csv';
import { displayName } from './display';
import type { Recurring } from './recurring';

/** One export row, shared by the CSV and the Excel export so both always have the same columns. */
export interface ExportRow { date: string; merchant: string; category: string; type: 'Income' | 'Transfer' | 'Expense'; amount: number; recurring: boolean; description: string }
export const EXPORT_HEADER = ['Date', 'Merchant', 'Category', 'Type', 'Amount', 'Currency', 'Recurring'] as const;
export const ORIGINAL_HEADER = 'Original description';

const typeOf = (t: Txn): ExportRow['type'] => (t.category === 'Income' ? 'Income' : t.category === 'Transfers' ? 'Transfer' : 'Expense');

/** A transaction belongs to a recurring charge when its merchant recurs and the amount is within ±10% of the usual one. */
function isRecurringTxn(t: Txn, recurring: Recurring[]): boolean {
  const r = recurring.find((x) => x.merchant === t.merchant);
  return !!r && t.amount < 0 && Math.abs(Math.abs(t.amount) - r.monthly) <= r.monthly * 0.1;
}

export function exportRows(txns: Txn[], recurring: Recurring[]): ExportRow[] {
  return [...txns].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).map((t) => ({
    date: t.date, merchant: displayName(t.merchant), category: t.category, type: typeOf(t),
    amount: Math.round(t.amount * 100) / 100, recurring: isRecurringTxn(t, recurring), description: t.description,
  }));
}

/** Quote a CSV field when needed; neutralise spreadsheet formulas in text fields. */
function field(v: string, text = false): string {
  let s = v;
  if (text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Excel-friendly categorised CSV: UTF-8 BOM, CRLF, fixed columns, no bank text unless asked. */
export function buildExportCsv(txns: Txn[], recurring: Recurring[], currency: Currency, includeOriginal = false): string {
  const header = [...EXPORT_HEADER, ...(includeOriginal ? [ORIGINAL_HEADER] : [])];
  const rows = exportRows(txns, recurring).map((r) => [
    r.date, field(r.merchant, true), r.category, r.type, r.amount.toFixed(2), currency, r.recurring ? 'Yes' : '',
    ...(includeOriginal ? [field(r.description, true)] : []),
  ].join(','));
  return '﻿' + [header.join(','), ...rows].join('\r\n') + '\r\n';
}

export function exportFileName(txns: Txn[], ext: 'csv' | 'xlsx' = 'csv'): string {
  const d = txns.map((t) => t.date).sort();
  return d.length ? `ledger-zero_${d[0]}_to_${d[d.length - 1]}.${ext}` : `ledger-zero.${ext}`;
}
