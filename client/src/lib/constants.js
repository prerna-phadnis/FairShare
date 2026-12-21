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
});

/** Created by `npm run seed`. */
export const DEMO_ACCOUNT = Object.freeze({ email: 'demo@fairshare.app', password: 'Demo@1234' });
