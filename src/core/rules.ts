import type { Category } from './categories';

const R: Array<[RegExp, Category]> = [
  // Cash withdrawals are spending (Other), not transfers, so the savings rate stays honest.
  [/\bATM WDL\b|\bATM CASH\b|\bCASH WITHDRAWAL\b/, 'Other'],
  [/\(UPI P2P\)/, 'Transfers'],
  [/\bATMCARD AMC\b/, 'Fees'],
  [/\b(INTEREST CREDIT|SALARY)\b/, 'Income'],
  [/\b(WIRELESS|VZW|VERIZON|T-MOBILE|TMOBILE|COMCAST|XFINITY|SPECTRUM|INTERNET|FIBER|WATER|SEWER|ELECTRIC|ENERGY|AIRTEL|JIO)\b|\bCITY OF\b.*\b(WATER|UTIL\w*|SEWER|POWER)\b/, 'Utilities'],
  [/\b(SWIGGY|ZOMATO)\b/, 'Dining'],
  [/\b(BIGBASKET|BLINKIT|ZEPTO|MORE RETAIL|MORE SUPERMARKET)\b/, 'Groceries'],
  [/\b(FLIPKART|MYNTRA)\b/, 'Shopping'],
  [/\b(IRCTC)\b/, 'Travel'],
  [/\b(OLA|RAPIDO|BMTC)\b/, 'Transport'],
  [/\b(BESCOM|JIO|AIRTEL)\b/, 'Utilities'],
  [/\b(APOLLO)\b/, 'Health'],
  [/\b(PVR)\b/, 'Entertainment'],
  [/\b(GOOGLE PLAY|GOOGLEPLAY|NETFLIX|SPOTIFY|OPENAI)\b/, 'Subscriptions'],
  [/\b(ZELLE|VENMO|CASH APP|CASHAPP|XFER|TRANSFER|AUTOPAY|CREDIT CARD PAYMENT|CARD PAYMENT|PAYMENT THANK)\b/, 'Transfers'],
  [/\b(PAYROLL|DIRECT DEP|SALARY|INTEREST PAID|REFUND|TAX REF)\b/, 'Income'],
  [/\b(NETFLIX|SPOTIFY|HULU|DISNEY\s?PLUS|HBO|APPLE\.COM\/BILL|ICLOUD|ADOBE|DROPBOX|AUDIBLE|NYT|NYTIMES|NEW YORK TIMES|PATREON|YOUTUBE PREMIUM|CHATGPT|OPENAI|MICROSOFT 365|GOOGLE ONE|PARAMOUNT|PEACOCK)\b/, 'Subscriptions'],
  [/\b(RENT|MORTGAGE|APTS?|APARTMENTS?|PROPERTY MGMT|HOA|LANDLORD)\b/, 'Housing'],
  [/\b(ELECTRIC|POWER (&|AND) LIGHT|WATER|GAS CO|INTERNET|COMCAST|XFINITY|SPECTRUM|VERIZON|AT&T|T-MOBILE|TMOBILE|QUICKLINK|SEWER|WASTE)\b/, 'Utilities'],
  [/\b(TRADER JOES?|WHOLE FOODS|KROGER|SAFEWAY|ALDI|PUBLIX|WEGMANS|COSTCO|SPROUTS|GROCERY|MARKET BASKET|FOOD LION)\b/, 'Groceries'],
  [/\b(STARBUCKS|CHIPOTLE|MCDONALDS?|DOORDASH|UBER EATS|GRUBHUB|PIZZA|CAFE|COFFEE|DINER|RESTAURANT|BURGER|TACO|SUSHI|SUBWAY|PANERA|DUNKIN|BAKERY|GRILL|KITCHEN)\b/, 'Dining'],
  [/\b(UBER EATS)\b/, 'Dining'],
  [/\b(SHELL|CHEVRON|EXXON|BP|MOBIL|UBER|LYFT|METRO TRANSIT|TRANSIT|PARKING|TOLL|FUEL|GAS STATION|CITIBIKE)\b/, 'Transport'],
  [/\b(AIRLINES?|DELTA|UNITED AIR|SOUTHWEST|AIRBNB|HOTEL|MARRIOTT|HILTON|EXPEDIA|BOOKING\.COM|AMTRAK)\b/, 'Travel'],
  [/\b(CVS|WALGREENS|PHARMACY|DENTAL|DENTIST|CLINIC|MEDICAL|HOSPITAL|OPTOMETRY|PLANET FITNESS|GYM|FITNESS|YMCA|DOCTOR)\b/, 'Health'],
  [/\b(AMC|CINEMA|THEATER|THEATRE|STEAM|TICKETMASTER|PLAYSTATION|NINTENDO|XBOX|BOWLING|CONCERT|MUSEUM)\b/, 'Entertainment'],
  [/\b(AMAZON|AMZN|TARGET|WALMART|BEST BUY|IKEA|HOME DEPOT|LOWES|NIKE|ETSY|EBAY|MACYS?|NORDSTROM|OLD NAVY|APPLE STORE)\b/, 'Shopping'],
  [/\b(FEE|OVERDRAFT|ATM|INTEREST CHARGE|LATE CHARGE|SERVICE CHARGE)\b/, 'Fees'],
];

/**
 * Returns a category for obvious merchants, or null when the on-device AI should decide.
 * Positive amounts are Income unless a rule says Transfer.
 */
export function ruleCategory(merchant: string, amount: number): Category | null {
  const m = merchant.toUpperCase();
  if (amount > 0) {
    for (const [re, cat] of R) if (cat === 'Transfers' && re.test(m)) return 'Transfers';
    return 'Income';
  }
  for (const [re, cat] of R) {
    if (cat === 'Income') continue;
    if (re.test(m)) return cat;
  }
  return null;
}
