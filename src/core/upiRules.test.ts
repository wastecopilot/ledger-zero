import { describe, expect, it } from 'vitest';
import { displayName } from './display';
import { normalizeMerchant } from './merchant';
import { prepareTxns } from './pipeline';
import { aiLabel, narrationRule, ruleCategory } from './rules';

const upi = (name: string, handle: string, note: string) => `WDL TFR UPI/DR/123456789012/${name}/HDFC/${handle}/${note} 0012345678901 AT 01234 SAMPLEPURA`;

describe('rules over the whole UPI narration', () => {
  it.each([
    ['bare 10-digit handle is a person', upi('RAVI KUMAR', '9876500011', 'g'), 'Transfers'],
    ['note auto', upi('SHIV', 'q1234@ybl', 'auto'), 'Transport'],
    ['note bus', upi('KSRTC', 'ksrtc@ok', 'bus fare'), 'Transport'],
    ['note cab', upi('MERU', 'meru@ok', 'cab'), 'Transport'],
    ['note ride', upi('NAMMA YATRI', 'ny@ok', 'Ride'), 'Transport'],
    ['note groc', upi('SRI LAKSHMI ST', 'paytmqr1@p', 'groc'), 'Groceries'],
    ['note vege', upi('RAMU', 'r@ok', 'vegetables'), 'Groceries'],
    ['note fruit', upi('FRESH', 'f@ok', 'fruits'), 'Groceries'],
    ['note milk', upi('NANDINI', 'n@ok', 'milk'), 'Groceries'],
    ['note Recu', upi('SOME SERVICE', 's@ok', 'Recurring'), 'Subscriptions'],
    ['note Refu', upi('SOME SHOP', 's@ok', 'Refund'), 'Income'],
    ['amazonaws', upi('AMAZON WEB SERVICES', 'amazonaws@icici', 'x'), 'Subscriptions'],
    ['AWS', upi('AWS INDIA', 'aws.in@hdfc', 'x'), 'Subscriptions'],
    ['googleclou', upi('GOOGLECLOU', 'gc@okaxis', 'x'), 'Subscriptions'],
    ['zepto', upi('KIRANAKART TECHNOLOG', 'zepto@ybl', 'x'), 'Groceries'],
    ['starbazaar', upi('TRENT HYPERMARKET', 'starbazaar.1@ok', 'x'), 'Groceries'],
    ['handle more.', upi('MORE RETAIL', 'more.63132@hdfc', 'curd'), 'Groceries'],
    ['keyword in the handle', upi('BUNDL TECHNOLOGIE', 'swiggy@yesb', 'Order'), 'Dining'],
  ])('%s', (_label, desc, cat) => {
    expect(narrationRule(desc, -100)).toBe(cat);
    const [t] = prepareTxns([{ id: 0, date: '2026-10-01', description: desc, amount: -100 }]);
    expect(t.source).toBe('rules'); // a rule hit means it never goes to the AI
  });
  it('a credit from a person is a transfer, a refund note is income', () => {
    expect(prepareTxns([{ id: 0, date: '2026-10-01', description: upi('RAVI', '9876500011', 'x').replace('UPI/DR', 'UPI/CR'), amount: 500 }])[0].category).toBe('Transfers');
    expect(prepareTxns([{ id: 0, date: '2026-10-01', description: upi('SHOP', 's@ok', 'Refund'), amount: 50 }])[0].category).toBe('Income');
  });
  it('unknown shops go to the AI with name, handle and note', () => {
    const d = upi('BLUE DOOR', 'bluedoor.12@okicici', 'Tickets');
    expect(prepareTxns([{ id: 0, date: '2026-10-01', description: d, amount: -100 }])[0].source).toBe('default');
    expect(aiLabel(d, normalizeMerchant(d))).toBe('BLUE DOOR | bluedoor.12@okicici | Tickets');
  });
  it('single-line bank rows map to Fees and Interest', () => {
    const atm = normalizeMerchant('DEBIT ATMCard AMC 400000*0000');
    expect(ruleCategory(atm, -236)).toBe('Fees');
    expect(displayName(normalizeMerchant('INTEREST CREDIT'))).toBe('Interest');
  });
});
