import * as expenseService from '../services/expense.service.js';

export async function listExpenses(req, res) {
  res.json(await expenseService.listExpenses(req.group, req.validated.query));
}

export async function createExpense(req, res) {
  const expense = await expenseService.createExpense(req.group, req.validated.body, req.userId);
  res.status(201).json({ expense });
}

export async function updateExpense(req, res) {
  const expense = await expenseService.updateExpense(req.group, req.validated.params.expenseId, req.validated.body);
  res.json({ expense });
}

export async function deleteExpense(req, res) {
  await expenseService.deleteExpense(req.group, req.validated.params.expenseId);
  res.status(204).end();
}
