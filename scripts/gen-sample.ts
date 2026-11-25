// Generates public/sample-statement.csv: ~250 fully synthetic, fictional rows over 3 months. Deterministic.
import { writeFileSync } from 'node:fs';

let seed = 20250101;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const between = (a: number, b: number) => Math.round((a + rnd() * (b - a)) * 100) / 100;
const code = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(rnd() * 32)]).join('');
const num = (n: number) => String(Math.floor(rnd() * n)).padStart(4, '0');

type Row = { d: string; desc: string; amt: number };
const rows: Row[] = [];
const MONTHS = ['2025-01', '2025-02', '2025-03'];
const fmt = (m: string, day: number) => { const [y, mo] = m.split('-'); return `${mo}/${String(Math.min(day, 28)).padStart(2, '0')}/${y}`; };
const add = (m: string, day: number, desc: string, amt: number) => rows.push({ d: fmt(m, day), desc, amt: -Math.abs(amt) });
const inc = (m: string, day: number, desc: string, amt: number) => rows.push({ d: fmt(m, day), desc, amt });

const subs: [string, number, number][] = [
  ['NETFLIX.COM', 15.49, 3], ['SPOTIFY USA', 11.99, 5], ['HULU 877-8244858', 17.99, 8], ['ADOBE CREATIVE CLOUD', 22.99, 9],
  ['PLANET FITNESS #1432', 24.99, 11], ['ICLOUD STORAGE APPLE.COM/BILL', 2.99, 12], ['NYTIMES DIGITAL', 17.0, 14], ['SQ *LUMEN PILATES', 89.0, 16],
];
const groceries = ["TRADER JOE'S #123", 'WHOLE FOODS MKT 10234', 'KROGER #4421', 'SAFEWAY STORE 0912', 'ALDI 52044'];
const diningBase = ['CHIPOTLE 1234', 'STARBUCKS STORE 05521', 'SQ *BLUE DOOR', 'TST* MAMAS', 'DOORDASH*PIZZA PALACE', 'SQ *SUNRISE BAKERY', 'TST* GOLDEN WOK', 'PANERA BREAD #2201'];
const transport = ['SHELL OIL 57444', 'CHEVRON 0091122', 'UBER *TRIP HELP.UBER.COM', 'LYFT *RIDE SUN 8PM', 'METRO TRANSIT FARE'];
const shopping = () => pick([`AMZN Mktp US*${code()}`, `AMAZON.COM*${code()}`, 'TARGET 00012345', 'BEST BUY 00001234', 'IKEA CANTON', 'SP * LINDEN GOODS']);
const people = ['ZELLE TO MAYA R', 'ZELLE TO DEV PATEL', 'ZELLE TO OAKLEY T', 'VENMO PAYMENT RENO F'];

for (const m of MONTHS) {
  inc(m, 1, 'ACME ROBOTICS PAYROLL DIRECT DEP', 2850);
  inc(m, 15, 'ACME ROBOTICS PAYROLL DIRECT DEP', 2850);
  add(m, 1, 'OAKRIDGE APTS RENT', 1450);
  add(m, 6, 'CITY POWER & LIGHT', between(78, 112));
  add(m, 7, 'METRO WATER SERVICE', between(38, 46));
  add(m, 18, 'QUICKLINK INTERNET', 59.99);
  add(m, 20, 'VERIZON WIRELESS', 72.0);
  add(m, 22, 'MONTHLY MAINTENANCE FEE', 12.0);
  for (const [desc, amt, day] of subs) add(m, day, desc, amt);
  for (let i = 0; i < 8; i++) add(m, 2 + i * 3, pick(groceries), between(24, 142));
  for (let i = 0; i < 22; i++) add(m, 1 + Math.floor(rnd() * 28), pick(diningBase), between(5, 58));
  for (let i = 0; i < 14; i++) add(m, 1 + Math.floor(rnd() * 28), pick(transport), between(6, 62));
  for (let i = 0; i < 11; i++) add(m, 1 + Math.floor(rnd() * 28), shopping(), between(9, 135));
  for (let i = 0; i < 3; i++) add(m, 1 + Math.floor(rnd() * 28), pick(people), between(15, 90));
  add(m, 13, 'PAYPAL *JOHNS', between(20, 45));
  add(m, 19, `CVS/PHARMACY #${num(9000)}`, between(8, 40));
  add(m, 24, `AMC THEATRES ${num(900)}`, between(14, 36));
  add(m, 26, 'HARBOR DENTAL GROUP', between(30, 120));
  inc(m, 21, 'ZELLE FROM DEV PATEL', between(20, 60));
}
add('2025-02', 10, 'DELTA AIR LINES 0062345678', 342.18);
add('2025-03', 8, 'MARRIOTT HOTELS 0441', 208.4);

rows.sort((a, b) => a.d.slice(6).concat(a.d.slice(0, 5)).localeCompare(b.d.slice(6).concat(b.d.slice(0, 5))));
const esc = (s: string) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const csv = ['Date,Description,Amount', ...rows.map((r) => `${r.d},${esc(r.desc)},${r.amt.toFixed(2)}`)].join('\n') + '\n';
writeFileSync(new URL('../public/sample-statement.csv', import.meta.url), csv);
console.log(`wrote ${rows.length} rows`);
