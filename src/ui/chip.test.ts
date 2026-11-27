import { describe, expect, it } from 'vitest';
import type { LogEntry } from '../ai/routingLog';
import { privacyChipLabel } from './chip';

const e = (p: Partial<LogEntry>): LogEntry => ({ time: 0, step: 's', ranOn: 'on_device', latencyMs: 1, bytesOut: 0, dataBytes: 0, ...p });

describe('privacy chip', () => {
  it('says nothing uploaded before any cloud request', () => {
    expect(privacyChipLabel([])).toBe('Private · nothing uploaded');
    expect(privacyChipLabel([e({ kind: 'call' }), e({ kind: 'timing' })])).toBe('Private · nothing uploaded');
    // an App Check failure before sending: nothing left the browser
    expect(privacyChipLabel([e({ ranOn: 'in_cloud', kind: 'error', bytesOut: 0 })])).toBe('Private · nothing uploaded');
  });
  it('says only totals shared after a savings plan or question was sent', () => {
    expect(privacyChipLabel([e({ kind: 'call' }), e({ ranOn: 'in_cloud', kind: 'call', bytesOut: 2400, dataBytes: 600 })])).toBe('Private · only totals shared');
  });
});
