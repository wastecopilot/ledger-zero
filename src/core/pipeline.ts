import type { RawTxn, Txn } from './categories';
import { normalizeMerchant } from './merchant';
import { ruleCategory } from './rules';

/** Normalize merchants and apply the rules engine. Unresolved rows start as "Other" / source "default". */
export function prepareTxns(raw: RawTxn[]): Txn[] {
  return raw.map((r) => {
    const merchant = normalizeMerchant(r.description);
    const cat = ruleCategory(merchant, r.amount);
    return { ...r, merchant, category: cat ?? 'Other', source: cat ? 'rules' : 'default' };
  });
}

/** Unique merchants that rules could not resolve (these are the only ones sent to the on-device model). */
export function unresolvedMerchants(txns: Txn[]): string[] {
  return [...new Set(txns.filter((t) => t.source === 'default').map((t) => t.merchant))];
}
