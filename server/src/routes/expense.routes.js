import { Router } from 'express';
import * as expenseController from '../controllers/expense.controller.js';
import { validate } from '../middleware/validate.js';
import {
  expenseBodySchema,
  expenseParamsSchema,
  listExpensesQuerySchema,
} from '../validators/expense.validators.js';

/** Mounted at /api/groups/:groupId/expenses after requireAuth and loadGroup (see group.routes.js). */
export const expenseRouter = Router({ mergeParams: true });

expenseRouter.get('/', validate({ query: listExpensesQuerySchema }), expenseController.listExpenses);
expenseRouter.post('/', validate({ body: expenseBodySchema }), expenseController.createExpense);
expenseRouter.put(
  '/:expenseId',
  validate({ params: expenseParamsSchema, body: expenseBodySchema }),
  expenseController.updateExpense,
);
expenseRouter.delete('/:expenseId', validate({ params: expenseParamsSchema }), expenseController.deleteExpense);
