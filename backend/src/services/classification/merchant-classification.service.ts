export const TRANSACTION_CATEGORIES = [
  'FUEL', 'FOOD', 'GROCERY', 'SHOPPING', 'TRAVEL', 'HOTEL', 'MEDICAL', 'UTILITIES',
  'ENTERTAINMENT', 'EDUCATION', 'RENT', 'INSURANCE', 'ATM', 'BANK_CHARGES', 'TRANSFER', 'OTHER'
] as const;

export type TransactionCategory = typeof TRANSACTION_CATEGORIES[number];

export const CATEGORY_KEYWORDS: Record<Exclude<TransactionCategory, 'OTHER'>, string[]> = {
  FUEL: ['PETROLEUM', 'PETROL', 'FUEL', 'HPCL', 'IOCL', 'INDIAN OIL', 'BPCL', 'BHARAT PETROLEUM', 'SHELL', 'NAYARA', 'RELIANCE PETROLEUM'],
  FOOD: ['SWIGGY', 'ZOMATO', 'RESTAURANT', 'CAFE', 'FOOD', 'EATS'],
  GROCERY: ['GROCERY', 'BIGBASKET', 'BLINKIT', 'ZEPTO', 'DMART', 'MORE SUPERMARKET', 'RELIANCE FRESH'],
  SHOPPING: ['AMAZON', 'FLIPKART', 'MYNTRA', 'AJIO', 'SHOPPING'],
  TRAVEL: ['UBER', 'OLA', 'IRCTC', 'INDIGO', 'AIR INDIA', 'RAPIDO', 'MAKEMYTRIP'],
  HOTEL: ['HOTEL', 'OYO', 'TAJ HOTELS', 'MARRIOTT'],
  MEDICAL: ['PHARMACY', 'APOLLO', 'MEDPLUS', 'HOSPITAL', 'MEDICAL'],
  UTILITIES: ['ELECTRICITY', 'BESCOM', 'TATA POWER', 'WATER BILL', 'BROADBAND', 'JIO', 'AIRTEL'],
  ENTERTAINMENT: ['NETFLIX', 'HOTSTAR', 'SPOTIFY', 'BOOKMYSHOW', 'PVR'],
  EDUCATION: ['SCHOOL', 'COLLEGE', 'UNIVERSITY', 'UDEMY', 'COURSERA'],
  RENT: ['RENT'],
  INSURANCE: ['INSURANCE', 'LIC', 'HDFC LIFE', 'ICICI PRUDENTIAL'],
  ATM: ['ATM', 'CASH WITHDRAWAL'],
  BANK_CHARGES: ['BANK CHARGE', 'SERVICE CHARGE', 'ANNUAL FEE', 'LATE FEE', 'PROCESSING FEE'],
  TRANSFER: ['NEFT', 'IMPS', 'RTGS', 'BANK TRANSFER', 'ACCOUNT TRANSFER']
};

const MERCHANT_ALIASES: Array<[string, string]> = ([
  ['BHARAT PETROLEUM', 'Bharat Petroleum'], ['INDIAN OIL', 'Indian Oil'], ['IOCL', 'Indian Oil'],
  ['HPCL', 'HPCL'], ['BPCL', 'Bharat Petroleum'], ['NAYARA', 'Nayara Energy'], ['SHELL', 'Shell'],
  ['SWIGGY', 'Swiggy'], ['ZOMATO', 'Zomato'], ['AMAZON', 'Amazon'], ['FLIPKART', 'Flipkart'],
  ['BIGBASKET', 'BigBasket'], ['BLINKIT', 'Blinkit'], ['ZEPTO', 'Zepto'], ['DMART', 'DMart'],
  ['UBER', 'Uber'], ['OLA', 'Ola'], ['IRCTC', 'IRCTC'], ['NETFLIX', 'Netflix'], ['SPOTIFY', 'Spotify']
] as Array<[string, string]>).sort((left, right) => right[0].length - left[0].length);

function normalizeForMatch(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function containsPhrase(text: string, keyword: string): boolean {
  const normalizedText = ` ${normalizeForMatch(text)} `;
  const normalizedKeyword = normalizeForMatch(keyword);
  return normalizedKeyword.length > 0 && normalizedText.includes(` ${normalizedKeyword} `);
}

export function classifyMerchant(description: string, merchantName: string | null = null): {
  category: TransactionCategory;
  merchantName: string | null;
} {
  const source = [description, merchantName ?? ''].join(' ');
  const existingMerchant = merchantName?.trim() || null;
  const alias = MERCHANT_ALIASES.find(([keyword]) => containsPhrase(source, keyword));
  const classifiedName = existingMerchant ?? alias?.[1] ?? null;
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS) as Array<[Exclude<TransactionCategory, 'OTHER'>, string[]]>) {
    if (keywords.some((keyword) => containsPhrase(source, keyword))) {
      return { category, merchantName: classifiedName };
    }
  }
  return { category: 'OTHER', merchantName: classifiedName };
}

export function categoryKeywords(category: string): string[] {
  if (category === 'OTHER') return [];
  return CATEGORY_KEYWORDS[category as Exclude<TransactionCategory, 'OTHER'>] ?? [];
}

export function matchingKeywordGroup(term: string): string[] {
  const normalizedTerm = normalizeForMatch(term);
  for (const keywords of Object.values(CATEGORY_KEYWORDS)) {
    if (keywords.some((keyword) => normalizeForMatch(keyword) === normalizedTerm)) return keywords;
  }
  return [];
}
