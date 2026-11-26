import { describe, expect, it } from 'vitest';
import { aggregate } from '../core/aggregate';
import { buildPacket, validatePacket } from '../core/packet';
import { prepareTxns } from '../core/pipeline';
import { ruleCategory } from '../core/rules';
import { anyGoalFilled, digitsOnly, formatAmountInput, goalFromInputs, monthWindow, parseOptionalAmount, toYm } from './goal';

const s = aggregate(prepareTxns([
  { id: 0, date: '2026-01-02', description: 'ACME PAYROLL', amount: 3000 },
  { id: 1, date: '2026-01-20', description: 'ATM WDL ATM CASH 0012', amount: -2000 },
]), []);

describe('optional goal form', () => {
  it('sends nothing for empty fields (placeholders are never values)', () => {
    const g = goalFromInputs('', '  ', '');
    expect(g).toEqual({ monthlySavingsTarget: null, purchase: null });
    expect(anyGoalFilled('', ' ', '')).toBe(false);
    const p = validatePacket(buildPacket(s, g, 'INR'));
    expect(p.goal).toEqual({ monthlySavingsTarget: null, purchase: null });
    expect(JSON.stringify(p)).not.toMatch(/40000|80000/);
  });
  it('uses only complete, filled fields', () => {
    expect(goalFromInputs('40,000', '', '')).toEqual({ monthlySavingsTarget: 40000, purchase: null });
    expect(goalFromInputs('', '80000', '').purchase).toBeNull(); // no month yet
    expect(goalFromInputs('', '80000', '2027-03').purchase).toEqual({ amount: 80000, month: '2027-03' });
    expect(anyGoalFilled('', '', '2027-03')).toBe(true);
  });
});

describe('amount fields', () => {
  it('keep digits only, including pasted text, max 9 digits', () => {
    expect(digitsOnly('₹ 40,000.50abc')).toBe('4000050');
    expect(digitsOnly('00012')).toBe('12');
    expect(digitsOnly('1234567890123')).toBe('123456789');
    expect(formatAmountInput('40000x', 'en-IN')).toBe('40,000');
    expect(formatAmountInput('1234567', 'en-IN')).toBe('12,34,567');
    expect(formatAmountInput('abc', 'en-US')).toBe('');
    expect(parseOptionalAmount('12,34,567')).toBe(1234567);
    expect(parseOptionalAmount('')).toBeNull();
  });
  it('month window spans this month to 24 months ahead; purchase needs month and year', () => {
    const w = monthWindow(new Date(2026, 10, 15)); // Nov 2026
    expect(w.years).toEqual([2026, 2027, 2028]);
    expect(w.monthsFor(2026)).toEqual([11, 12]);
    expect(w.monthsFor(2028)).toEqual(Array.from({ length: 11 }, (_, i) => i + 1));
    expect(toYm('2027', '')).toBe('');
    expect(goalFromInputs('', '80,000', toYm('', '03'))).toEqual({ monthlySavingsTarget: null, purchase: null });
    expect(goalFromInputs('', '80,000', toYm('2027', '03')).purchase).toEqual({ amount: 80000, month: '2027-03' });
  });
});

describe('cash withdrawals are spending', () => {
  it('ATM cash is Other and counts toward spend', () => {
    expect(ruleCategory('ATM WDL ATM CASH', -2000)).toBe('Other');
    expect(s.totalSpend).toBe(2000);
    expect(s.savingsRate).toBeCloseTo(33.33, 1);
  });
});
