import { describe, expect, it } from 'vitest';
import { aggregate } from '../core/aggregate';
import { buildPacket, validatePacket } from '../core/packet';
import { prepareTxns } from '../core/pipeline';
import { ruleCategory } from '../core/rules';
import { anyGoalFilled, goalFromInputs } from './goal';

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

describe('cash withdrawals are spending', () => {
  it('ATM cash is Other and counts toward spend', () => {
    expect(ruleCategory('ATM WDL ATM CASH', -2000)).toBe('Other');
    expect(s.totalSpend).toBe(2000);
    expect(s.savingsRate).toBeCloseTo(33.33, 1);
  });
});
