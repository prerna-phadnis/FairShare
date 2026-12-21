import { z } from 'zod';
import { MAX_AMOUNT_MINOR } from '../config/constants.js';
import { isObjectId } from '../utils/objectId.js';

/** A trimmed string with friendly "X is required" / "X is too long" messages. */
export const text = (label, { min = 1, max }) =>
  z
    .string({ error: (issue) => (issue.input === undefined ? `${label} is required` : `${label} must be text`) })
    .trim()
    .min(min, min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

export const objectId = (label = 'Id') =>
  z.string({ error: `${label} is required` }).refine(isObjectId, `${label} is not a valid id`);

/** Money in the API is always an integer number of minor units (paise/cents): 1250.50 INR -> 125050. */
export const amountMinor = (label = 'Amount') =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number of paise/cents`)
    .positive(`${label} must be greater than zero`)
    .max(MAX_AMOUNT_MINOR, `${label} is too large`);

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Accepts "YYYY-MM-DD" or a full ISO timestamp. Allows a day of slack for time zones. */
export const pastOrPresentDate = z.coerce
  .date({ error: 'Enter a valid date' })
  .refine((date) => date.getTime() <= Date.now() + ONE_DAY_MS, 'Date cannot be in the future')
  .refine((date) => date.getUTCFullYear() >= 2000, 'Date must be in the year 2000 or later');
