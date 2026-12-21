import { z } from 'zod';
import { SPLIT_TYPES, getSplitError } from '../../../shared/split.js';
import { CATEGORIES, MAX_AMOUNT_MINOR, MAX_MEMBERS_PER_GROUP } from '../config/constants.js';
import { amountMinor, objectId, pastOrPresentDate, text } from './common.js';

const splitEntry = z.object({
  member: objectId('Member'),
  amount: z.number().int().min(0).max(MAX_AMOUNT_MINOR).optional(),
  percentage: z.number().min(0).max(100).optional(),
});

export const expenseBodySchema = z
  .object({
    description: text('Description', { max: 100 }),
    amount: amountMinor(),
    category: z.enum(CATEGORIES, { error: 'Choose a valid category' }).default('other'),
    paidBy: objectId('Payer'),
    splitType: z.enum(SPLIT_TYPES, { error: `Split type must be one of ${SPLIT_TYPES.join(', ')}` }),
    splits: z
      .array(splitEntry)
      .min(1, 'Choose at least one person to split with')
      .max(MAX_MEMBERS_PER_GROUP),
    date: pastOrPresentDate.optional(),
  })
  // Cross-field rules (exact amounts sum to the total, percentages sum to 100, no duplicates)
  // live in shared/split.js so the React form shows exactly the same message.
  .superRefine((expense, ctx) => {
    // An empty list has already been reported by .min(1) above (Zod still runs this refinement
    // after that check fails), and getSplitError would report it a second time.
    if (expense.splits.length === 0) return;
    const message = getSplitError(expense);
    if (message) ctx.addIssue({ code: 'custom', path: ['splits'], message });
  });

export const expenseParamsSchema = z.object({ expenseId: objectId('Expense') });

export const listExpensesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  category: z.enum(CATEGORIES).optional(),
  paidBy: objectId('Payer').optional(),
  q: z.string().trim().max(100).optional(),
});
