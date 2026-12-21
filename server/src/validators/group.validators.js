import { z } from 'zod';
import { CURRENCIES, MAX_MEMBERS_PER_GROUP } from '../config/constants.js';
import { objectId, text } from './common.js';

const memberName = text('Member name', { max: 40 });

export const createGroupSchema = z.object({
  name: text('Group name', { max: 60 }),
  description: z.string().trim().max(200, 'Description must be at most 200 characters').default(''),
  currency: z.enum(CURRENCIES, { error: `Currency must be one of ${CURRENCIES.join(', ')}` }).default('INR'),
  // The creator is added automatically, so this lists everyone else.
  members: z
    .array(memberName)
    .max(MAX_MEMBERS_PER_GROUP - 1, `A group can have at most ${MAX_MEMBERS_PER_GROUP} members`)
    .default([])
    .refine((names) => new Set(names.map((name) => name.toLowerCase())).size === names.length, 'Member names must be unique'),
});

export const updateGroupSchema = z
  .object({
    name: text('Group name', { max: 60 }).optional(),
    description: z.string().trim().max(200, 'Description must be at most 200 characters').optional(),
  })
  .refine((body) => body.name !== undefined || body.description !== undefined, 'Nothing to update');

export const addMemberSchema = z.object({ name: memberName });

export const memberParamsSchema = z.object({ memberId: objectId('Member') });
