import { computeShares } from '../../../shared/split.js';
import { Expense } from '../models/Expense.js';
import { ApiError } from '../utils/ApiError.js';
import { startOfTodayUTC } from '../utils/date.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { touchGroup } from './group.service.js';

/** Newest first; _id breaks ties so pages never overlap when two expenses share a timestamp. */
const NEWEST_FIRST = { date: -1, createdAt: -1, _id: -1 };

async function findExpense(group, expenseId) {
  const expense = await Expense.findOne({ _id: expenseId, group: group._id });
  if (!expense) throw ApiError.notFound('Expense not found');
  return expense;
}

/**
 * Check that everyone involved belongs to the group, then resolve the split into stored shares.
 * The validator has already checked the split's arithmetic (shared/split.js getSplitError).
 */
function toStoredExpense(group, { description, amount, category, paidBy, splitType, splits }) {
  if (!group.hasMember(paidBy)) {
    throw ApiError.invalidField('paidBy', 'The payer must be a member of this group');
  }
  if (!splits.every((split) => group.hasMember(split.member))) {
    throw ApiError.invalidField('splits', 'Everyone in the split must be a member of this group');
  }
  return { description, amount, category, paidBy, splitType, splits: computeShares({ amount, splitType, splits }) };
}

export async function listExpenses(group, { page, limit, category, paidBy, q }) {
  const filter = { group: group._id };
  if (category) filter.category = category;
  if (paidBy) filter.paidBy = paidBy;
  if (q) filter.description = { $regex: escapeRegex(q), $options: 'i' };

  const [items, total] = await Promise.all([
    Expense.find(filter)
      .sort(NEWEST_FIRST)
      .skip((page - 1) * limit)
      .limit(limit),
    Expense.countDocuments(filter),
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function createExpense(group, body, userId) {
  const expense = await Expense.create({
    ...toStoredExpense(group, body),
    group: group._id,
    date: body.date ?? startOfTodayUTC(),
    createdBy: userId,
  });
  await touchGroup(group._id);
  return expense;
}

/** Replaces every field; a missing date keeps the stored one rather than resetting it to today. */
export async function updateExpense(group, expenseId, body) {
  const expense = await findExpense(group, expenseId);
  expense.set(toStoredExpense(group, body));
  if (body.date) expense.date = body.date;
  await expense.save();
  await touchGroup(group._id);
  return expense;
}

export async function deleteExpense(group, expenseId) {
  const deleted = await Expense.findOneAndDelete({ _id: expenseId, group: group._id });
  if (!deleted) throw ApiError.notFound('Expense not found');
  await touchGroup(group._id);
}
