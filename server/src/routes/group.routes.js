import { Router } from 'express';
import * as groupController from '../controllers/group.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { loadGroup } from '../middleware/loadGroup.js';
import { validate } from '../middleware/validate.js';
import {
  addMemberSchema,
  createGroupSchema,
  memberParamsSchema,
  updateGroupSchema,
} from '../validators/group.validators.js';
import { expenseRouter } from './expense.routes.js';
import { settlementRouter } from './settlement.routes.js';

export const groupRouter = Router();

groupRouter.use(requireAuth);

groupRouter.get('/', groupController.listGroups);
groupRouter.post('/', validate({ body: createGroupSchema }), groupController.createGroup);

// loadGroup runs before validate, so another user's group is a 404 even when the body is invalid.
groupRouter.get('/:groupId', loadGroup, groupController.getGroup);
groupRouter.patch('/:groupId', loadGroup, validate({ body: updateGroupSchema }), groupController.updateGroup);
groupRouter.delete('/:groupId', loadGroup, groupController.deleteGroup);
groupRouter.get('/:groupId/summary', loadGroup, groupController.getSummary);

groupRouter.post('/:groupId/members', loadGroup, validate({ body: addMemberSchema }), groupController.addMember);
groupRouter.delete(
  '/:groupId/members/:memberId',
  loadGroup,
  validate({ params: memberParamsSchema }),
  groupController.removeMember,
);

groupRouter.use('/:groupId/expenses', loadGroup, expenseRouter);
groupRouter.use('/:groupId/settlements', loadGroup, settlementRouter);
