import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fake Gemini Nano behind the real runLocal(): answers every merchant in the prompt as Dining.
vi.mock('./firebase', () => ({
  getLocalModel: () => ({
    generateContent: async (prompt: string) => {
      const n = prompt.split('\n').filter((l) => /^\d+\. /.test(l)).length;
      return { response: { inferenceSource: 'on_device', text: () => JSON.stringify({ items: Array.from({ length: n }, (_, i) => ({ i, category: (globalThis as { __aiAnswer?: string }).__aiAnswer ?? 'Dining' })) }) } };
    },
  }),
  getCloudModel: () => { throw new Error('cloud must not be used'); },
  getFirebase: () => { throw new Error('not used'); },
  DEFAULT_CLOUD_MODEL: 'test-model',
  SORT_SCHEMA: {},
}));

import { categorizeTxns } from './categorize';
import { getLog, logTotals, resetLog } from './routingLog';
import { clearCache } from '../data/db';

const raw = [
  { id: 0, date: '2026-01-02', description: 'SQ *BLUE DOOR', amount: -20 },
  { id: 1, date: '2026-01-03', description: 'TST* MAMAS', amount: -15 },
  { id: 2, date: '2026-01-04', description: 'SQ *SUNRISE NOOK', amount: -9 },
  { id: 3, date: '2026-01-05', description: 'NETFLIX.COM', amount: -15.49 },
];

describe('on-device counters have one source of truth', () => {
  beforeEach(async () => { resetLog(); await clearCache(); });

  it('every on-device batch adds a routing-log row and AI-sorted rows imply on-device calls', async () => {
    const r = await categorizeTxns(raw, true, () => {});
    const t = logTotals();
    expect(r.stats.ai).toBe(3);
    expect(t.deviceCalls).toBe(1); // one batch of 3 merchants
    expect(getLog()[0]).toMatchObject({ step: 'sort merchants', ranOn: 'on_device', bytesOut: 0, dataBytes: 0 });
    expect(t.cloudCalls).toBe(0);
  });

  it('a shop the AI left as Other is remembered and not sent again', async () => {
    (globalThis as { __aiAnswer?: string }).__aiAnswer = 'Other';
    const first = await categorizeTxns(raw, true, () => {});
    expect(first.txns.filter((t) => t.source === 'ai' && t.category === 'Other')).toHaveLength(3);
    resetLog();
    const second = await categorizeTxns(raw, true, () => {});
    expect(logTotals().deviceCalls).toBe(0);
    expect(second.stats.cache).toBe(3);
    delete (globalThis as { __aiAnswer?: string }).__aiAnswer;
  });

  it('merchants remembered from an earlier run count as "cache", not as new on-device sorting', async () => {
    await categorizeTxns(raw, true, () => {});
    resetLog();
    const second = await categorizeTxns(raw, true, () => {});
    expect(second.stats.ai).toBe(0);
    expect(second.stats.cache).toBe(3);
    expect(logTotals().deviceCalls).toBe(0);
  });
});
