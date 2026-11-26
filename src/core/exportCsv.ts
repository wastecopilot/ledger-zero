import type { Txn } from './categories';
import type { Currency } from './csv';
import { displayName } from './display';
import type { Recurring } from './recurring';

/** Quote a CSV field when needed; neutralise spreadsheet formulas in text fields. */
function field(v: string, text = false): string {
  let s = v;
  if (text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const typeOf = (t: Txn) => (t.category === 'Income' ? 'Income' : t.category === 'Transfers' ? 'Transfer' : 'Expense');

/** A transaction belongs to a recurring charge when its merchant recurs and the amount is within ±10% of the usual one. */
function isRecurringTxn(t: Txn, recurring: Recurring[]): boolean {
  const r = recurring.find((x) => x.merchant === t.merchant);
  return !!r && t.amount < 0 && Math.abs(Math.abs(t.amount) - r.monthly) <= r.monthly * 0.1;
}

/** Excel-friendly categorised CSV: UTF-8 BOM, CRLF, fixed columns, no bank text unless asked. */
export function buildExportCsv(txns: Txn[], recurring: Recurring[], currency: Currency, includeOriginal = false): string {
  const header = ['Date', 'Merchant', 'Category', 'Type', 'Amount', 'Currency', 'Recurring', ...(includeOriginal ? ['Original description'] : [])];
  const rows = [...txns].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).map((t) => [
    t.date,
    field(displayName(t.merchant), true),
    t.category,
    typeOf(t),
    t.amount.toFixed(2),
    currency,
    isRecurringTxn(t, recurring) ? 'Yes' : '',
    ...(includeOriginal ? [field(t.description, true)] : []),
  ].join(','));
  return '﻿' + [header.join(','), ...rows].join('\r\n') + '\r\n';
}

export function exportFileName(txns: Txn[]): string {
  const d = txns.map((t) => t.date).sort();
  return d.length ? `ledger-zero_${d[0]}_to_${d[d.length - 1]}.csv` : 'ledger-zero.csv';
}
