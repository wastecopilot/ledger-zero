import { openDB, type DBSchema } from 'idb';
import type { Category } from '../core/categories';

interface Entry { merchant: string; category: Category; by: 'ai' | 'user' }
interface Schema extends DBSchema { merchants: { key: string; value: Entry } }

const db = () => openDB<Schema>('ledger-zero', 1, { upgrade(d) { d.createObjectStore('merchants', { keyPath: 'merchant' }); } });

/** Local-only merchant -> category cache. Lives in this browser's IndexedDB and is never uploaded. */
export async function loadCache(): Promise<Map<string, Entry>> {
  try {
    const all = await (await db()).getAll('merchants');
    return new Map(all.map((e) => [e.merchant, e]));
  } catch { return new Map(); }
}
export async function saveAi(entries: [string, Category][]): Promise<void> {
  try {
    const d = await db();
    const tx = d.transaction('merchants', 'readwrite');
    for (const [merchant, category] of entries) {
      const ex = await tx.store.get(merchant);
      if (!ex || ex.by !== 'user') await tx.store.put({ merchant, category, by: 'ai' });
    }
    await tx.done;
  } catch { /* cache is best-effort */ }
}
export async function saveUser(merchant: string, category: Category): Promise<void> {
  try { await (await db()).put('merchants', { merchant, category, by: 'user' }); } catch { /* best-effort */ }
}
export async function clearCache(): Promise<void> {
  try { await (await db()).clear('merchants'); } catch { /* best-effort */ }
}
