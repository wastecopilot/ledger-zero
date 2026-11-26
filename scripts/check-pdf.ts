// Usage: npm run check:pdf -- <path/to/statement.pdf>   (password via env PDF_PASSWORD if needed)
// Runs the same PDF reader as the app, in Node. Prints ONLY counts and PASS/FAIL:
// never descriptions, names, amounts, dates or account numbers.
import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { openPdfWith, parseStatementPages, PdfPasswordError, type PdfLib } from '../src/core/pdf';

const file = process.argv[2];
if (!file) { console.log('usage: npm run check:pdf -- <path.pdf>'); process.exit(2); }

try {
  const pages = await openPdfWith(pdfjs as unknown as PdfLib, new Uint8Array(readFileSync(file)), process.env.PDF_PASSWORD || undefined);
  const s = parseStatementPages(pages);
  const bal = s.checks.balance;
  const pass = !s.error && ((!!bal && bal.checked > 0 && bal.ok === bal.checked) || s.checks.summary.matches);
  console.log(`strategy: ${s.error ? 'none' : s.strategy ?? 'unknown'}`);
  console.log(`rows: ${s.rows.length}`);
  console.log(`debit count: ${s.rows.filter((r) => r.debit > 0).length}`);
  console.log(`credit count: ${s.rows.filter((r) => r.credit > 0).length}`);
  console.log(`rows that chain: ${bal ? `${bal.ok} of ${bal.checked}` : 'n/a'}`);
  console.log(`summary matches: ${s.checks.summary.found ? (s.checks.summary.matches ? 'yes' : 'no') : 'no (no summary found)'}`);
  console.log(pass ? 'PASS' : s.warning ? 'FAIL (partially verified)' : 'FAIL');
  process.exit(pass ? 0 : 1);
} catch (e) {
  if (e instanceof PdfPasswordError) console.log(e.reason === 'need' ? 'password required: set PDF_PASSWORD' : 'wrong password');
  else console.log('could not open the PDF');
  console.log('FAIL');
  process.exit(1);
}
