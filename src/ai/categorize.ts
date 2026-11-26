import { CATEGORIES, isCategory, type Category, type RawTxn, type Txn } from '../core/categories';
import { prepareTxns, unresolvedMerchants } from '../core/pipeline';
import { aiLabel } from '../core/rules';
import { loadCache, saveAi, saveUser } from '../data/db';
import { runLocal } from './run';
import { SORT_SCHEMA } from './firebase';


function buildPrompt(merchants: string[]): string {
  return [
    'You sort bank-statement merchants into spending categories.',
    `Allowed categories: ${CATEGORIES.filter((c) => c !== 'Income').join(', ')}.`,
    'Use "Other" only if nothing fits. Reply with JSON: {"items":[{"i":<number>,"category":"<category>"}]} with one item per merchant.',
    'A line may be "name | UPI handle | note"; names and notes are often cut short. UPI notes are abbreviated (groc = groceries, vege = vegetables, recu = recurring, refu = refund, auto = auto-rickshaw).',
    "If the name is a person rather than a business, use Transfers.",
    'Merchants:',
    ...merchants.map((m, i) => `${i}. ${m}`),
  ].join('\n');
}

/** Sort one batch on-device. Returns validated categories by index; throws if nothing valid came back. */
async function classifyBatch(step: string, merchants: string[], labelOf?: (m: string) => string): Promise<{ cats: Map<number, Category>; latencyMs: number }> {
  const r = await runLocal(step, buildPrompt(labelOf ? merchants.map(labelOf) : merchants), SORT_SCHEMA, (raw) => {
    const items = (raw as { items?: unknown })?.items;
    if (!Array.isArray(items)) throw new Error('Model reply had no items array');
    const cats = new Map<number, Category>();
    for (const it of items as { i?: unknown; category?: unknown }[]) {
      if (Number.isInteger(it?.i) && (it.i as number) >= 0 && (it.i as number) < merchants.length && isCategory(it.category)) cats.set(it.i as number, it.category);
    }
    if (cats.size === 0) throw new Error('Model reply had no valid categories');
    return cats;
  });
  return { cats: r.data, latencyMs: r.latencyMs };
}

const FATAL = /unavailable|not (ready|available|supported)|download|NotSupported|NotAllowed|on-device|device model|user activation/i;

export interface AiRunStats { done: number; total: number; failed: number }
/**
 * Sequentially sort merchants on-device in batches (default ~20); a failing batch is halved and retried.
 * Missing or invalid answers become "Other". Stops with `fatal` set if the on-device model is not usable.
 */
export async function classifyMerchants(
  merchants: string[], onProgress: (s: AiRunStats) => void,
  opts: { batchSize?: number; step?: string; signal?: AbortSignal; labelOf?: (m: string) => string; onBatch?: (batch: string[], cats: Map<number, Category>, latencyMs: number) => void } = {},
): Promise<{ result: Map<string, Category>; failed: number; failedMerchants: Set<string>; fatal?: string; skipped?: boolean }> {
  const result = new Map<string, Category>();
  const step = opts.step ?? 'sort merchants';
  const stats = { done: 0, total: merchants.length, failed: 0 };
  let singleFailures = 0;
  const failedMerchants = new Set<string>();
  let fatal: string | undefined;
  const queue: string[][] = [];
  // As few prompts as possible: ~40 short merchant names stay well under the on-device prompt budget.
  const size = opts.batchSize ?? 40;
  let skipped = false;
  const abort = opts.signal ? new Promise<never>((_, rej) => opts.signal!.addEventListener('abort', () => rej(new Error('Skipped by you')), { once: true })) : null;
  abort?.catch(() => {});
  for (let i = 0; i < merchants.length; i += size) queue.push(merchants.slice(i, i + size));
  while (queue.length && !fatal) {
    if (opts.signal?.aborted) { skipped = true; break; }
    const batch = queue.shift()!;
    try {
      const { cats, latencyMs } = await (abort ? Promise.race([classifyBatch(step, batch, opts.labelOf), abort]) : classifyBatch(step, batch, opts.labelOf));
      batch.forEach((m, i) => result.set(m, cats.get(i) ?? 'Other'));
      stats.done += batch.length;
      singleFailures = 0;
      opts.onBatch?.(batch, cats, latencyMs);
    } catch (e) {
      if (opts.signal?.aborted) { skipped = true; break; }
      const msg = e instanceof Error ? e.message : String(e);
      if (FATAL.test(msg) && !/valid categories|items array|JSON/i.test(msg)) { fatal = msg; break; }
      if (batch.length > 1) {
        const h = Math.ceil(batch.length / 2);
        queue.unshift(batch.slice(0, h), batch.slice(h));
      } else {
        failedMerchants.add(batch[0]); stats.done++; stats.failed++;
        if (++singleFailures >= 3) { fatal = `On-device model kept failing: ${msg}`; break; }
      }
    }
    onProgress({ ...stats });
  }
  return { result, failed: stats.failed, failedMerchants, fatal, skipped };
}

/** ai = rows sorted by on-device calls in this run (each call is in the routing log); cache = rows remembered from earlier runs. */
export interface SortStats { total: number; rules: number; ai: number; cache: number; user: number; unsorted: number }
export const countStats = (txns: Txn[]): SortStats => ({
  total: txns.length,
  rules: txns.filter((t) => t.source === 'rules').length,
  ai: txns.filter((t) => t.source === 'ai').length,
  cache: txns.filter((t) => t.source === 'cache').length,
  user: txns.filter((t) => t.source === 'user').length,
  unsorted: txns.filter((t) => t.source === 'default').length,
});

/**
 * Full sort: rules first, then cached/corrected merchants, then the unresolved unique merchants on-device.
 * With useAI=false (on-device AI unavailable) the rest stay "Other": rules-only, nothing is uploaded.
 */
/** Rules first, then this laptop's remembered categories (including "checked, left as Other"). */
export async function prepareSort(raw: RawTxn[]): Promise<{ txns: Txn[]; todo: string[]; labelOf: (m: string) => string }> {
  const txns = prepareTxns(raw);
  const cache = await loadCache();
  for (const t of txns) {
    const c = cache.get(t.merchant);
    if (!c) continue;
    if (c.by === 'user') { t.category = c.category; t.source = 'user'; }
    else if (t.source === 'default') { t.category = c.category; t.source = 'cache'; }
  }
  const labels = new Map<string, string>();
  for (const t of txns) if (t.source === 'default' && !labels.has(t.merchant)) labels.set(t.merchant, aiLabel(t.description, t.merchant));
  return { txns, todo: unresolvedMerchants(txns), labelOf: (m) => labels.get(m) ?? m };
}

/** Applies on-device results to still-unsorted rows (user corrections always win). */
export function applyAi(txns: Txn[], results: Map<string, Category>): Txn[] {
  return txns.map((t) => (t.source === 'default' && results.has(t.merchant) ? { ...t, category: results.get(t.merchant)!, source: 'ai' as const } : t));
}

/** One-shot sort (used by tests and non-live callers). The live UI uses prepareSort + classifyMerchants batches. */
export async function categorizeTxns(
  raw: RawTxn[], useAI: boolean, onProgress: (s: AiRunStats) => void, opts: { signal?: AbortSignal; batchSize?: number } = {},
): Promise<{ txns: Txn[]; stats: SortStats; aiError?: string }> {
  const prep = await prepareSort(raw);
  let txns = prep.txns;
  let aiError: string | undefined;
  if (prep.todo.length && useAI) {
    onProgress({ done: 0, total: prep.todo.length, failed: 0 });
    const { result, fatal, skipped } = await classifyMerchants(prep.todo, onProgress, { step: 'sort merchants', signal: opts.signal, batchSize: opts.batchSize, labelOf: prep.labelOf });
    aiError = fatal ?? (skipped ? 'Skipped by you' : undefined);
    txns = applyAi(txns, result);
    await saveAi([...result]); // "Other" is remembered too: checked, so not sent again
  }
  return { txns, stats: countStats(txns), aiError };
}

/** User correction: applies to every row with that merchant and persists locally. */
export async function correctMerchant(txns: Txn[], merchant: string, category: Category): Promise<Txn[]> {
  await saveUser(merchant, category);
  return txns.map((t) => (t.merchant === merchant ? { ...t, category, source: 'user' as const } : t));
}
