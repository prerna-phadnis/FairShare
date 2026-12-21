/**
 * Limits shared with the API. These mirror server/src/config/constants.js and the Zod schemas in
 * server/src/validators/, so the forms reject the same input the server would: keep them in step.
 */

export const CURRENCIES = Object.freeze(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY']);
export const DEFAULT_CURRENCY = 'INR';

/** Including the creator, who is added automatically. */
export const MAX_MEMBERS_PER_GROUP = 50;

export const LIMITS = Object.freeze({
  userNameMin: 2,
  userNameMax: 60,
  emailMax: 254,
  passwordMin: 8,
  passwordMax: 72,
  groupNameMax: 60,
  groupDescriptionMax: 200,
  memberNameMax: 40,
  expenseDescriptionMax: 100,
  settlementNoteMax: 100,
});

/** Largest single amount the API accepts, in minor units (₹1 crore). */
export const MAX_AMOUNT_MINOR = 1_000_000_000;

/** Expenses shown per page on the group page. */
export const EXPENSES_PER_PAGE = 10;

/** The API's categories (server CATEGORIES) with a label and a decorative icon for each. */
export const CATEGORIES = Object.freeze([
  { value: 'food', label: 'Food & drink', icon: '🍽️' },
  { value: 'groceries', label: 'Groceries', icon: '🛒' },
  { value: 'travel', label: 'Travel', icon: '✈️' },
  { value: 'stay', label: 'Stay', icon: '🏨' },
  { value: 'utilities', label: 'Utilities', icon: '💡' },
  { value: 'rent', label: 'Rent', icon: '🏠' },
  { value: 'shopping', label: 'Shopping', icon: '🛍️' },
  { value: 'entertainment', label: 'Entertainment', icon: '🎬' },
  { value: 'other', label: 'Other', icon: '📦' },
]);

export const DEFAULT_CATEGORY = 'other';

/** Label and icon for a category value; an unknown value is shown as itself. */
export function categoryInfo(value) {
  return CATEGORIES.find((category) => category.value === value) ?? { value, label: value, icon: '📦' };
}

/** Created by `npm run seed`. */
export const DEMO_ACCOUNT = Object.freeze({ email: 'demo@fairshare.app', password: 'Demo@1234' });
