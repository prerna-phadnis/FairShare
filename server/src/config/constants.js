export const CURRENCIES = Object.freeze(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY']);

export const CATEGORIES = Object.freeze([
  'food',
  'groceries',
  'travel',
  'stay',
  'utilities',
  'rent',
  'shopping',
  'entertainment',
  'other',
]);

/** Largest single amount accepted, in minor units (₹1 crore). Keeps split arithmetic far below 2^53. */
export const MAX_AMOUNT_MINOR = 1_000_000_000;

export const MAX_MEMBERS_PER_GROUP = 50;

export const AUTH_COOKIE = 'fairshare_token';

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
