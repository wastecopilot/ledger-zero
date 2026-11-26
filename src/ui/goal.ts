import type { Goal } from '../core/packet';

/** Parses an optional money field. Empty means "not given" (placeholders are never values). */
export function parseOptionalAmount(s: string): number | null {
  const t = s.replace(/[$₹€£,\s]/g, '');
  if (!t) return null;
  const n = parseFloat(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Builds the goal from the three optional form fields; anything empty or incomplete is left out. */
export function goalFromInputs(target: string, amount: string, month: string): Goal {
  const a = parseOptionalAmount(amount);
  const m = month.trim();
  return {
    monthlySavingsTarget: parseOptionalAmount(target),
    purchase: a != null && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? { amount: a, month: m } : null,
  };
}

export const anyGoalFilled = (...fields: string[]) => fields.some((f) => f.trim() !== '');
