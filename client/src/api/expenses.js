import { api } from './client.js';
import { groupPath } from './groups.js';

const expensesPath = (groupId) => `${groupPath(groupId)}/expenses`;
const expensePath = (groupId, expenseId) => `${expensesPath(groupId)}/${encodeURIComponent(expenseId)}`;

/**
 * One page of a group's expenses, newest first.
 * @returns {Promise<{ items: object[], pagination: { page: number, limit: number, total: number, totalPages: number } }>}
 */
export function listExpenses(groupId, { page = 1, limit, q, category, paidBy } = {}, { signal } = {}) {
  const params = new URLSearchParams({ page: String(page) });
  if (limit) params.set('limit', String(limit));
  if (q) params.set('q', q);
  if (category) params.set('category', category);
  if (paidBy) params.set('paidBy', paidBy);
  return api.get(`${expensesPath(groupId)}?${params}`, { signal });
}

/** @param {{ description: string, amount: number, category: string, paidBy: string, splitType: string, splits: object[], date?: string }} expense */
export async function createExpense(groupId, expense) {
  const { expense: created } = await api.post(expensesPath(groupId), expense);
  return created;
}

/** Replaces every field of the expense. */
export async function updateExpense(groupId, expenseId, expense) {
  const { expense: updated } = await api.put(expensePath(groupId, expenseId), expense);
  return updated;
}

export function deleteExpense(groupId, expenseId) {
  return api.delete(expensePath(groupId, expenseId));
}
