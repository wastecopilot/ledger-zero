import type { RawTxn, Txn } from './categories';
import { normalizeMerchant } from './merchant';
import { narrationRule, ruleCategory } from './rules';

/** Normalize merchants and apply the rules engine. Unresolved rows start as "Other" / source "default". */
export function prepareTxns(raw: RawTxn[]): Txn[] {
  return raw.map((r) => {
    const merchant = normalizeMerchant(r.description);
    const byName = ruleCategory(merchant, r.amount);
    const byNarration = narrationRule(r.description, r.amount);
    // credits: a person (Transfers) or a refund note beats the generic Income default
    const cat = r.amount > 0 ? (byNarration === 'Transfers' || byNarration === 'Income' ? byNarration : byName) : (byName ?? byNarration);
    return { ...r, merchant, category: cat ?? 'Other', source: cat ? 'rules' : 'default' };
  });
}

/** Unique merchants that rules could not resolve (these are the only ones sent to the on-device model). */
export function unresolvedMerchants(txns: Txn[]): string[] {
  return [...new Set(txns.filter((t) => t.source === 'default').map((t) => t.merchant))];
}
