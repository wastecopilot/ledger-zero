import { describe, expect, it } from 'vitest';
import { parseAmount, parseCsv, parseDate, flipSigns } from './csv';
import { normalizeMerchant } from './merchant';
import { ruleCategory } from './rules';
import { prepareTxns } from './pipeline';
import { detectRecurring } from './recurring';
import { aggregate } from './aggregate';
import { buildPacket, packetBytes, PayloadGuardError, validatePacket } from './packet';

describe('csv', () => {
  it('parses amounts', () => {
    expect(parseAmount('$1,234.50')).toBe(1234.5);
    expect(parseAmount('(45.10)')).toBe(-45.1);
    expect(parseAmount('-3')).toBe(-3);
    expect(parseAmount('abc')).toBeNull();
  });
  it('parses dates', () => {
    expect(parseDate('03/07/2025')).toBe('2025-03-07');
    expect(parseDate('2025-3-7T10:00')).toBe('2025-03-07');
    expect(parseDate('13/45/2025')).toBeNull();
  });
  it('auto-detects Date/Description/Amount', () => {
    const r = parseCsv('Date,Description,Amount\n01/05/2025,COFFEE,-4.50\n01/06/2025,PAYROLL,"1,000.00"');
    expect(r.txns).toHaveLength(2);
    expect(r.txns[1].amount).toBe(1000);
  });
  it('handles debit/credit columns', () => {
    const r = parseCsv('Posted Date,Details,Debit,Credit\n2025-01-05,SHOP,12.00,\n2025-01-06,PAY,,500');
    expect(r.txns.map((t) => t.amount)).toEqual([-12, 500]);
  });
  it('flags positive-spend files and flips', () => {
    const r = parseCsv('Date,Merchant,Amount\n1/1/2025,A,5\n1/2/2025,B,6\n1/3/2025,C,7\n1/4/2025,D,-100');
    expect(r.mostlyPositive).toBe(true);
    expect(flipSigns(r.txns)[0].amount).toBe(-5);
  });
  it('returns null mapping when undetectable', () => {
    expect(parseCsv('a,b,c\n1,2,3').mapping).toBeNull();
  });
});

describe('merchant + rules', () => {
  it('normalizes noisy descriptions', () => {
    expect(normalizeMerchant('POS DEBIT STARBUCKS STORE 05521 SEATTLE WA')).toBe('STARBUCKS STORE SEATTLE');
    expect(normalizeMerchant('AMZN Mktp US*2K3AB9')).toBe('AMZN MKTP');
    expect(normalizeMerchant('SQ *BLUE DOOR')).toBe('BLUE DOOR');
    expect(normalizeMerchant('TST* MAMAS')).toBe('MAMAS');
    expect(normalizeMerchant('PAYPAL *JOHNS')).toBe('JOHNS');
  });
  it('rules sort obvious merchants and leave the rest', () => {
    expect(ruleCategory('NETFLIX', -15)).toBe('Subscriptions');
    expect(ruleCategory('BLUE DOOR', -20)).toBeNull();
    expect(ruleCategory('ACME PAYROLL', 2000)).toBe('Income');
    expect(ruleCategory('ZELLE FROM MAYA', 50)).toBe('Transfers');
    expect(ruleCategory('SOMETHING', 10)).toBe('Income');
  });
});

const mk = (merchant: string, date: string, amount: number) => ({ id: 0, date, description: merchant, amount });
describe('recurring + aggregate', () => {
  const raw = [
    mk('NETFLIX', '2025-01-03', -15.49), mk('NETFLIX', '2025-02-03', -15.49), mk('NETFLIX', '2025-03-03', -15.99),
    mk('GYM CO', '2025-01-10', -20), mk('GYM CO', '2025-02-10', -40),
    mk('TRADER JOES', '2025-01-02', -50), mk('TRADER JOES', '2025-01-09', -52), mk('TRADER JOES', '2025-02-02', -51),
    mk('ACME PAYROLL', '2025-01-15', 3000), mk('ACME PAYROLL', '2025-02-15', 3000), mk('ACME PAYROLL', '2025-03-15', 3000),
  ];
  const txns = prepareTxns(raw);
  const rec = detectRecurring(txns);
  it('detects only true recurring charges', () => {
    expect(rec.map((r) => r.merchant)).toEqual(['NETFLIX']);
    expect(rec[0].annual).toBeCloseTo(rec[0].monthly * 12, 1);
  });
  it('aggregates', () => {
    const s = aggregate(txns, rec);
    expect(s.months).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(s.totalIncome).toBe(9000);
    expect(s.byCategory.Subscriptions).toBeCloseTo(46.97, 2);
    expect(s.subscriptionCount).toBe(1);
    expect(s.periodDays).toBe(73);
    expect(s.monthly[2].days).toBe(15);
  });
});

describe('payload guard', () => {
  const s = aggregate(prepareTxns([mk('NETFLIX', '2025-01-03', -15.49), mk('ACME PAYROLL', '2025-01-15', 3000)]), []);
  const goal = { monthlySavingsTarget: 500, purchase: { amount: 1200, month: '2026-03' } };
  it('accepts a clean packet', () => {
    const p = buildPacket(s, goal, 'USD', 'Can I afford a $1,200 trip in March?');
    expect(validatePacket(p, ['NETFLIX']).v).toBe(1);
    expect(packetBytes(p)).toBeGreaterThan(50);
  });
  it('uses the real period for per-month figures', () => {
    const half = aggregate(prepareTxns([mk('SHOP', '2025-01-01', -100), mk('SHOP', '2025-01-15', -200), mk('ACME PAYROLL', '2025-01-15', 3000)]), []);
    expect(half.periodDays).toBe(15);
    const p = buildPacket(half, goal, 'USD');
    expect(p.periodDays).toBe(15);
    expect(p.monthCount).toBe(0.5);
    expect(p.avgMonthlySpend).toBe(609); // 300 / (15 / 30.4375), whole units
    expect(p.shortStatement).toBe(true);
    expect(() => validatePacket({ ...p, shortStatement: 'yes' })).toThrow(PayloadGuardError);
    expect(() => validatePacket({ ...p, avgMonthlySpend: 608.75 })).toThrow(PayloadGuardError);
    expect(Object.values(p.categoryMonthlyAvg).every(Number.isInteger)).toBe(true);
    expect(() => validatePacket({ ...p, periodDays: 15.5 })).toThrow(PayloadGuardError);
  });
  it('utility keywords are Utilities and fees/bills are never subscriptions', () => {
    for (const m of ['VERIZON WIRELESS', 'VZW WEBPAY', 'COMCAST CABLE', 'CITY OF AUSTIN WATER', 'METRO FIBER', 'AIRTEL PREPAID', 'GREEN ENERGY CO']) expect(ruleCategory(m, -50)).toBe('Utilities');
    const t = prepareTxns([mk('MONTHLY MAINTENANCE FEE', '2025-01-05', -12), mk('MONTHLY MAINTENANCE FEE', '2025-02-05', -12), mk('MONTHLY MAINTENANCE FEE', '2025-03-05', -12),
      mk('VERIZON WIRELESS', '2025-01-20', -72), mk('VERIZON WIRELESS', '2025-02-20', -72), mk('NETFLIX', '2025-01-03', -15.49), mk('NETFLIX', '2025-02-03', -15.49)]);
    expect(detectRecurring(t).map((r) => r.merchant)).toEqual(['NETFLIX']);
  });
  it('blocks extra fields', () => {
    const p = { ...buildPacket(s, goal, 'USD'), merchants: ['NETFLIX'] };
    expect(() => validatePacket(p)).toThrow(PayloadGuardError);
  });
  it('blocks unknown categories and unrounded numbers', () => {
    const p = buildPacket(s, goal, 'USD');
    expect(() => validatePacket({ ...p, categoryMonthlyAvg: { Netflix: 1 } })).toThrow(PayloadGuardError);
    expect(() => validatePacket({ ...p, avgMonthlySpend: 12.3456 })).toThrow(PayloadGuardError);
  });
  it('allows only the four currency codes', () => {
    expect(validatePacket(buildPacket(s, goal, 'INR')).currency).toBe('INR');
    expect(() => validatePacket({ ...buildPacket(s, goal, 'USD'), currency: 'JPY' })).toThrow(PayloadGuardError);
  });
  it('blocks bad month labels', () => {
    const p = buildPacket(s, goal, 'USD');
    expect(() => validatePacket({ ...p, monthly: [{ month: '2025-01-03', spend: 1, income: 1 }] })).toThrow(PayloadGuardError);
  });
  it('blocks risky questions', () => {
    expect(() => validatePacket(buildPacket(s, goal, 'USD', 'my card 4111111111111111'))).toThrow(PayloadGuardError);
    expect(() => validatePacket(buildPacket(s, goal, 'USD', 'x'.repeat(301)))).toThrow(PayloadGuardError);
    expect(() => validatePacket(buildPacket(s, goal, 'USD', 'Should I cancel netflix?'), ['NETFLIX'])).toThrow(PayloadGuardError);
  });
});
