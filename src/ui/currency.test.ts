import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countStats } from '../ai/categorize';
import { aggregate } from '../core/aggregate';
import { parseCsv } from '../core/csv';
import { currenciesMentioned, currencyMismatchMessage } from '../core/currencyText';
import { buildPacket, validatePacket } from '../core/packet';
import { prepareTxns } from '../core/pipeline';
import { detectRecurring } from '../core/recurring';
import { exampleQuestions, goalPlaceholders } from './goal';
import { preferredSample, switchLabel } from './samples';

describe('currency in questions', () => {
  it.each([
    ['can i spend 60 Rs this month', ['INR']],
    ['Can I spend Rs.500?', ['INR']],
    ['₹500 on dinner?', ['INR']],
    ['how many rupees can I save', ['INR']],
    ['budget in INR please', ['INR']],
    ['$20 a week on coffee', ['USD']],
    ['20 dollars', ['USD']],
    ['€30 or £30?', ['EUR', 'GBP']],
    ['I earn $ but spend ₹ - what now?', ['INR', 'USD']],
    ['Can I afford a 1,200 trip in March?', []],
    ['first things first', []],
  ])('%s', (q, want) => expect(currenciesMentioned(q)).toEqual(want));

  it('blocks a question in another currency with a plain local message', () => {
    expect(currencyMismatchMessage('can i spend 60 Rs this month', 'USD')).toBe('Your statement is in US dollars, so please ask using dollars.');
    expect(currencyMismatchMessage('can I spend $20?', 'INR')).toBe('Your statement is in rupees, so please ask using rupees.');
    expect(currencyMismatchMessage('mix of ₹ and $', 'INR')).toBe('Your statement is in rupees, so please ask using rupees.');
  });
  it('sends a question in the same currency or with none', () => {
    expect(currencyMismatchMessage('can i spend 60 Rs this month', 'INR')).toBeNull();
    expect(currencyMismatchMessage('can I spend 60 this month', 'INR')).toBeNull();
    expect(currencyMismatchMessage('$20 ok?', 'USD')).toBeNull();
  });
});

describe('currency-aware examples', () => {
  it('INR uses rupee examples with Indian grouping', () => {
    expect(exampleQuestions('INR')).toEqual(['Can I afford a ₹25,000 trip in March?', 'How can I save ₹5,000 more a month?', 'How long to build a ₹2,00,000 emergency fund?']);
    expect(goalPlaceholders('INR')).toEqual({ save: 'e.g. 5,000', price: 'e.g. 25,000' });
  });
  it('USD keeps the dollar examples', () => {
    expect(exampleQuestions('USD')).toEqual(['Can I afford a $1,200 trip in March?', 'How can I save $300 more a month?', 'How long to build a $5,000 emergency fund?']);
    expect(goalPlaceholders('USD')).toEqual({ save: 'e.g. 500', price: 'e.g. 1,200' });
  });
});

describe('built-in samples', () => {
  it('picks rupees for en-IN or Asia/Kolkata, dollars otherwise', () => {
    expect(preferredSample('en-IN', 'Europe/London')).toBe('inr');
    expect(preferredSample('en-US', 'Asia/Kolkata')).toBe('inr');
    expect(preferredSample('en-US', 'America/New_York')).toBe('usd');
    expect(switchLabel('inr')).toBe('Prefer dollars? Try the dollar sample');
    expect(switchLabel('usd')).toBe('Prefer rupees? Try the rupee sample');
  });
  it('the rupee sample reads as INR through the normal path, keeps every row and fills Transfers', () => {
    const text = readFileSync(resolve(process.cwd(), 'public/sample-statement-inr.csv'), 'utf-8');
    const p = parseCsv(text);
    expect(p.currency).toBe('INR');
    expect(p.dateOrder).toBe('DMY');
    expect(p.skipped).toBe(0);
    expect(p.txns).toHaveLength(text.trim().split('\n').length - 1);
    const txns = prepareTxns(p.txns);
    expect(txns.filter((t) => t.category === 'Transfers').length).toBeGreaterThan(0);
    const st = countStats(txns);
    expect(st.total).toBe(txns.length);
    expect(st.rules + st.unsorted).toBe(st.total); // before any AI: every row is either rule-sorted or waiting for the on-device AI
    expect(st.unsorted).toBeGreaterThan(0); // real work for the on-device AI
    const s = aggregate(txns, detectRecurring(txns));
    expect(s.totalIncome).toBeGreaterThan(0);
    expect(validatePacket(buildPacket(s, { monthlySavingsTarget: null, purchase: null }, p.currency, 'can i spend 60 Rs this month')).currency).toBe('INR');
  });
});
