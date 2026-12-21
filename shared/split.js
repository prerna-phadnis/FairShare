/**
 * Split arithmetic shared by the API (authoritative) and the React client (live preview).
 *
 * All money values are integers in minor units (paise / cents). Working in integers
 * means a split can never "lose" or "invent" a paisa through floating-point rounding:
 * every function here guarantees that the returned shares add up exactly to `amount`.
 */

export const SPLIT_TYPES = Object.freeze(['equal', 'exact', 'percentage']);

/** Percentages are accepted with up to 2 decimals, i.e. in basis points (1% = 100 bp). */
export const FULL_PERCENT_BP = 10_000;

export const percentToBasisPoints = (percentage) => Math.round(Number(percentage) * 100);

const sum = (values) => values.reduce((total, value) => total + value, 0);

/**
 * Divide `amount` equally between members. The leftover paise (amount % n) are handed
 * out one each to the first members, so ₹100.00 / 3 becomes 33.34, 33.33, 33.33.
 */
export function splitEqually(amount, memberIds) {
  const count = memberIds.length;
  if (count === 0) return [];
  const base = Math.floor(amount / count);
  const remainder = amount - base * count;
  return memberIds.map((member, index) => ({
    member,
    amount: base + (index < remainder ? 1 : 0),
  }));
}

/**
 * Divide `amount` by percentage using the largest-remainder method: everyone gets the
 * floor of their exact share, then the paise lost to flooring go to the members with
 * the largest fractional parts (ties broken by input order, so results are deterministic).
 *
 * Expects percentages that add up to exactly 100 (validated before this is called).
 */
export function splitByPercentage(amount, splits) {
  const parts = splits.map((split, index) => {
    const exact = amount * percentToBasisPoints(split.percentage);
    return {
      index,
      floor: Math.floor(exact / FULL_PERCENT_BP),
      fraction: exact % FULL_PERCENT_BP,
    };
  });

  let leftover = amount - sum(parts.map((part) => part.floor));
  const extra = new Array(splits.length).fill(0);
  const byFraction = [...parts].sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const part of byFraction) {
    if (leftover === 0) break;
    extra[part.index] = 1;
    leftover -= 1;
  }

  return splits.map((split, index) => ({
    member: split.member,
    amount: parts[index].floor + extra[index],
    percentage: split.percentage,
  }));
}

/** Exact splits are taken as given; the caller must have checked that they sum to `amount`. */
export function splitExactly(splits) {
  return splits.map(({ member, amount }) => ({ member, amount }));
}

/**
 * Compute every member's share of an expense.
 * @param {{ amount: number, splitType: 'equal'|'exact'|'percentage', splits: Array<{member: string, amount?: number, percentage?: number}> }} expense
 */
export function computeShares({ amount, splitType, splits }) {
  switch (splitType) {
    case 'equal':
      return splitEqually(amount, splits.map((split) => split.member));
    case 'exact':
      return splitExactly(splits);
    case 'percentage':
      return splitByPercentage(amount, splits);
    default:
      throw new Error(`Unknown split type: ${splitType}`);
  }
}

/**
 * Describe what is wrong with a split, or return null when it is valid.
 * Used by the API validator and by the form, so both report the same message.
 */
export function getSplitError({ amount, splitType, splits }) {
  if (!Array.isArray(splits) || splits.length === 0) {
    return 'Choose at least one person to split with';
  }
  const memberIds = splits.map((split) => split.member);
  if (new Set(memberIds).size !== memberIds.length) {
    return 'Each person can appear only once in a split';
  }

  if (splitType === 'exact') {
    if (splits.some((split) => !Number.isInteger(split.amount) || split.amount < 0)) {
      return 'Enter a valid amount for every person';
    }
    const total = sum(splits.map((split) => split.amount));
    if (total !== amount) {
      const difference = amount - total;
      return difference > 0
        ? `Shares are ${formatMinor(difference)} short of the total`
        : `Shares exceed the total by ${formatMinor(-difference)}`;
    }
  }

  if (splitType === 'percentage') {
    const invalid = splits.some((split) => {
      const value = Number(split.percentage);
      return (
        split.percentage === undefined ||
        split.percentage === null ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100 ||
        Math.abs(value * 100 - Math.round(value * 100)) > 1e-9
      );
    });
    if (invalid) return 'Percentages must be between 0 and 100 with at most 2 decimals';
    const totalBp = sum(splits.map((split) => percentToBasisPoints(split.percentage)));
    if (totalBp !== FULL_PERCENT_BP) {
      return `Percentages add up to ${(totalBp / 100).toFixed(2).replace(/\.00$/, '')}%, they must add up to 100%`;
    }
  }

  return null;
}

/** Plain "1,234.50" formatting for validation messages (currency symbol is added by the UI). */
export function formatMinor(minor) {
  const sign = minor < 0 ? '-' : '';
  const absolute = Math.abs(minor);
  const major = Math.floor(absolute / 100).toLocaleString('en-IN');
  const fraction = String(absolute % 100).padStart(2, '0');
  return `${sign}${major}.${fraction}`;
}
