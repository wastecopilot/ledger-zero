// Generates public/sample-statement-inr.csv: a made-up rupee statement (about 3 months) for one person.
// Fully fictional: no real people, phone numbers, account numbers or bank names. Deterministic seed.
// The currency is detected from the file like any real file (INR in the headers, lakh grouping in balances).
import { writeFileSync } from 'node:fs';

let seed = 20261001;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const amt = (a: number, b: number) => Math.round(a + rnd() * (b - a));
const ref = () => String(Math.floor(rnd() * 1e12)).padStart(12, '0');
const branch = () => `${String(Math.floor(rnd() * 1e13)).padStart(13, '0')} AT 00000 SAMPLE NAGAR`;
// UPI narration: UPI/<DR|CR>/<ref>/<name>/<bank code>/<handle>/<note> + branch reference. Bank codes and handles are fictional.
const upi = (dir: 'DR' | 'CR', name: string, handle: string, note: string) => `${dir === 'DR' ? 'WDL TFR' : 'DEP TFR'} UPI/${dir}/${ref()}/${name}/XYZB/${handle}/${note} ${branch()}`;

type Row = { day: number; month: number; desc: string; debit: number; credit: number };
const rows: Row[] = [];
const MONTHS = [9, 10, 11]; // Sep-Nov 2026
const dr = (month: number, day: number, desc: string, a: number) => rows.push({ month, day: Math.min(day, 28), desc, debit: a, credit: 0 });
const cr = (month: number, day: number, desc: string, a: number) => rows.push({ month, day: Math.min(day, 28), desc, debit: 0, credit: a });

// People (fictional names; 10-digit numeric handles that are not real phone numbers) -> Transfers
const people = [['ARJUN K', '0000010001'], ['MEERA S', '0000010002'], ['FLATMATE KITTY', '0000010003'], ['VIKRAM R', '0000010004']];
// Shops the rules don't know -> sorted by the on-device AI
const unusual = [['TRIVENI SWEETS', 'triveni.11@pay', 'sweets'], ['BLUE MOON STUDIO', 'bluemoon@pay', 'Pay'], ['SAI KRUPA ENTERPRISES', 'saikrupa.ent@upi', 'order'],
  ['GREEN LEAF NURSERY', 'greenleaf.n@pay', 'plants'], ['NAMMA TIFFIN CENTRE', 'nammatiffin@upi', 'Payment'], ['KAVYA TAILORS', 'kavya.t@pay', 'stitching']];

for (const m of MONTHS) {
  cr(m, 1, 'NEFT CR-ACME TECH PVT LTD-SALARY', 72000);
  dr(m, 2, upi('DR', 'SHREE HOMES RENT', 'shreehomes@upi', 'rent'), 18000);
  dr(m, 5, 'EMI LOAN A/C XXXX0000 INSTALMENT', 6500);
  dr(m, 7, upi('DR', 'BESCOM', 'bescom@upi', 'electricity'), amt(1100, 1650));
  dr(m, 8, upi('DR', 'JIO PREPAID', 'jio@upi', 'recharge'), 299);
  dr(m, 9, upi('DR', 'SKYLINE FIBER BROADBAND', 'skylinefiber@upi', 'Recurring'), 799);
  dr(m, 11, upi('DR', 'NETFLIX', 'netflix@upi', 'Recurring'), 649);
  dr(m, 12, upi('DR', 'SPOTIFY', 'spotify@upi', 'Recurring'), 119);
  dr(m, 14, upi('DR', 'GOOGLECLOU', 'googleclou@upi', 'storage'), 130);
  dr(m, 20, 'ATM WDL ATM CASH 000123 SAMPLE NAGAR', pick([2000, 3000, 5000]));
  dr(m, 26, 'ATM WDL ATM CASH 000123 SAMPLE NAGAR', pick([1000, 2000]));
  dr(m, 22, 'DEBIT ATMCard AMC 400000*0000', m === 10 ? 236 : 0);
  for (let i = 0; i < 6; i++) dr(m, 2 + i * 4, upi('DR', pick(['BIGBASKET', 'BLINKIT', 'ZEPTO MARKETPLACE']), pick(['bigbasket@upi', 'blinkit@upi', 'zepto@upi']), 'groc'), amt(280, 1900));
  for (let i = 0; i < 7; i++) dr(m, 1 + Math.floor(rnd() * 28), upi('DR', pick(['SWIGGY', 'ZOMATO']), pick(['swiggy@upi', 'zomato@upi']), 'Order'), amt(180, 760));
  for (let i = 0; i < 6; i++) dr(m, 1 + Math.floor(rnd() * 28), upi('DR', pick(['RAPIDO', 'UBER INDIA', 'OLA CABS', 'AUTO RIDE']), pick(['rapido@upi', 'uber@upi', 'olacabs@upi', 'autostand@upi']), pick(['Ride', 'auto', 'cab'])), amt(60, 420));
  for (let i = 0; i < 3; i++) { const [n, h] = pick(people); dr(m, 1 + Math.floor(rnd() * 28), upi('DR', n, h, 'UPI'), amt(200, 2500)); }
  { const [n, h] = pick(people); cr(m, 1 + Math.floor(rnd() * 28), upi('CR', n, h, 'UPI'), amt(300, 1500)); }
  for (let i = 0; i < 3; i++) { const [n, h, note] = pick(unusual); dr(m, 1 + Math.floor(rnd() * 28), upi('DR', n, h, note), amt(150, 2200)); }
  dr(m, 16, upi('DR', 'APOLLO PHARMACY', 'apollo@upi', 'Medicine'), amt(150, 900));
  dr(m, 24, upi('DR', 'PVR CINEMAS', 'pvr@upi', 'Tickets'), amt(350, 900));
  if (m === 10) dr(m, 18, upi('DR', 'IRCTC', 'irctc@upi', 'train'), 2340);
  cr(m, 28, 'INTEREST CREDIT', m === 11 ? 412 : 0);
}

const valid = rows.filter((r) => r.debit > 0 || r.credit > 0).sort((a, b) => a.month - b.month || a.day - b.day);
const inr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let bal = 120000;
const pad = (n: number) => String(n).padStart(2, '0');
const esc = (s: string) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const out = ['Date,Narration,Withdrawal (INR),Deposit (INR),Balance (INR)'];
for (const r of valid) {
  bal = Math.round((bal - r.debit + r.credit) * 100) / 100;
  out.push([`${pad(r.day)}/${pad(r.month)}/2026`, esc(r.desc), r.debit ? esc(inr(r.debit)) : '', r.credit ? esc(inr(r.credit)) : '', esc(inr(bal))].join(','));
}
writeFileSync(new URL('../public/sample-statement-inr.csv', import.meta.url), out.join('\n') + '\n');
console.log(`wrote ${valid.length} rows`);
