import { z } from 'zod';
import { amountMinor, objectId, pastOrPresentDate } from './common.js';

export const settlementBodySchema = z
  .object({
    from: objectId('Payer'),
    to: objectId('Receiver'),
    amount: amountMinor(),
    date: pastOrPresentDate.optional(),
    note: z.string().trim().max(100, 'Note must be at most 100 characters').default(''),
  })
  .refine((settlement) => settlement.from !== settlement.to, {
    path: ['to'],
    message: 'Payer and receiver must be different people',
  });

export const settlementParamsSchema = z.object({ settlementId: objectId('Settlement') });
