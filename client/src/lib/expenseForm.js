/**
 * The add/edit expense form's rules, kept apart from React so they can be tested directly.
 *
 * The split arithmetic and its messages come from shared/split.js, the same module the API's
 * validator uses, so the form says exactly what the server would ("Shares are 100.00 short of the
 * total") and the preview shows exactly the shares the server will store.
 */
import { FULL_PERCENT_BP, getSplitError, percentToBasisPoints, splitByPercentage, splitEqually } from '../../../shared/split.js';
import { CATEGORIES, DEFAULT_CATEGORY, LIMITS, MAX_AMOUNT_MINOR } from './constants.js';
import { dateInputError, todayInputValue, toDateInputValue } from './dates.js';
import { parseAmount, toAmountInput } from './money.js';
import { textError } from './validation.js';

export const SPLIT_TYPE_OPTIONS = Object.freeze([
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact amounts' },
  { value: 'percentage', label: 'Percentages' },
]);

/** Fields in the order they appear, which is also the order problems are reported in. */
export const EXPENSE_FIELDS = Object.freeze(['description', 'amount', 'date', 'paidBy', 'category', 'splits']);

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
const filled = (text) => typeof text === 'string' && text.trim() !== '';

/** "33.5" -> 33.5; anything that isn't a plain non-negative decimal -> NaN (getSplitError reports it). */
function parsePercentage(text) {
  const trimmed = text.trim();
  return /^(\d+(\.\d+)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/**
 * The form's starting values. Each split type keeps its own inputs, so switching between them
 * doesn't lose what was typed: `equal` is the list of ticked member ids, `exact` and `percentage`
 * map member id -> text typed. Editing prefills everything from the stored expense, and the exact
 * inputs from its stored shares whatever its type, so "switch to exact amounts" starts from them.
 */
export function initialExpenseValues(group, expense) {
  const memberIds = group.members.map((member) => member.id);
  if (!expense) {
    return {
      description: '',
      amount: '',
      date: todayInputValue(),
      paidBy: memberIds[0] ?? '',
      category: DEFAULT_CATEGORY,
      splitType: 'equal',
      equal: memberIds,
      exact: {},
      percentage: {},
    };
  }

  const shares = expense.splits.map((split) => ({ ...split, member: String(split.member) }));
  return {
    description: expense.description,
    amount: toAmountInput(expense.amount),
    date: toDateInputValue(expense.date),
    paidBy: String(expense.paidBy),
    category: expense.category,
    splitType: expense.splitType,
    equal: expense.splitType === 'equal' ? shares.map((share) => share.member) : memberIds,
    exact: Object.fromEntries(shares.map((share) => [share.member, toAmountInput(share.amount)])),
    percentage:
      expense.splitType === 'percentage'
        ? Object.fromEntries(shares.map((share) => [share.member, String(share.percentage)]))
        : {},
  };
}

function amountError(text, amount) {
  if (!filled(text)) return 'Amount is required';
  if (amount === null) return 'Enter an amount like 250 or 1,250.50';
  if (amount <= 0) return 'Amount must be greater than zero';
  if (amount > MAX_AMOUNT_MINOR) return 'Amount is too large';
  return undefined;
}

/**
 * Everything the form shows, worked out from its values:
 * - fieldErrors: { field: message } for description, amount, date, paidBy, category;
 * - splitError: the shared/split.js message for the split, or null;
 * - shares: { memberId: minor units } that each person would owe (equal and percentage previews);
 * - remaining: minor units still to assign (exact) or basis points (percentage), null if unknown;
 * - payload: the request body, and valid: whether it can be sent.
 * Members with a blank or zero exact/percentage entry are not part of the split.
 *
 * @param {object} values From initialExpenseValues, as edited.
 * @param {{ memberIds: string[], today?: string }} context The group's member ids, in order.
 */
export function deriveExpense(values, { memberIds, today = todayInputValue() }) {
  const amount = parseAmount(values.amount);
  const fieldErrors = {
    description: textError('Description', values.description, { max: LIMITS.expenseDescriptionMax }),
    amount: amountError(values.amount, amount),
    date: dateInputError(values.date, today),
    paidBy: memberIds.includes(values.paidBy) ? undefined : 'Choose who paid',
    category: CATEGORIES.some((category) => category.value === values.category) ? undefined : 'Choose a valid category',
  };
  for (const field of Object.keys(fieldErrors)) if (!fieldErrors[field]) delete fieldErrors[field];
  const total = fieldErrors.amount ? null : amount;

  let splits;
  let shares = {};
  let remaining = null;

  if (values.splitType === 'exact') {
    splits = memberIds
      .filter((id) => filled(values.exact[id]))
      .map((member) => ({ member, amount: parseAmount(values.exact[member]) ?? Number.NaN }))
      .filter((split) => split.amount !== 0);
    const readable = splits.every((split) => Number.isInteger(split.amount));
    if (total !== null && readable) remaining = total - sum(splits.map((split) => split.amount));
  } else if (values.splitType === 'percentage') {
    splits = memberIds
      .filter((id) => filled(values.percentage[id]))
      .map((member) => ({ member, percentage: parsePercentage(values.percentage[member]) }))
      .filter((split) => split.percentage !== 0);
    if (splits.every((split) => Number.isFinite(split.percentage))) {
      remaining = FULL_PERCENT_BP - sum(splits.map((split) => percentToBasisPoints(split.percentage)));
    }
  } else {
    splits = memberIds.filter((id) => values.equal.includes(id)).map((member) => ({ member }));
  }

  // Until there is a total, check everything except "do the shares add up to it" (for exact
  // splits that check is left out by comparing against the shares' own sum).
  const amountForCheck = total ?? sum(splits.map((split) => (Number.isInteger(split.amount) ? split.amount : 0)));
  const splitError = getSplitError({ amount: amountForCheck, splitType: values.splitType, splits });

  if (total !== null && !splitError) {
    const computed =
      values.splitType === 'equal'
        ? splitEqually(
            total,
            splits.map((split) => split.member),
          )
        : values.splitType === 'percentage'
          ? splitByPercentage(total, splits)
          : splits;
    shares = Object.fromEntries(computed.map((share) => [share.member, share.amount]));
  }

  const valid = Object.keys(fieldErrors).length === 0 && !splitError;
  return {
    amount: total,
    fieldErrors,
    splitError,
    shares,
    remaining,
    valid,
    payload: valid
      ? {
          description: values.description.trim(),
          amount: total,
          category: values.category,
          paidBy: values.paidBy,
          splitType: values.splitType,
          splits,
          date: values.date,
        }
      : null,
  };
}

/** The first thing stopping the form from being saved, in the order the fields appear. */
export function firstProblem({ fieldErrors, splitError }) {
  for (const field of EXPENSE_FIELDS) {
    if (field === 'splits' && splitError) return splitError;
    if (fieldErrors[field]) return fieldErrors[field];
  }
  return null;
}
