import { describe, expect, it } from 'vitest';
import {
  SPLIT_TYPES,
  computeShares,
  formatMinor,
  getSplitError,
  splitByPercentage,
  splitEqually,
  splitExactly,
} from '../../../shared/split.js';
import { MAX_AMOUNT_MINOR } from '../../src/config/constants.js';

const total = (shares) => shares.reduce((sum, share) => sum + share.amount, 0);
const amounts = (shares) => shares.map((share) => share.amount);

/** Deterministic PRNG (mulberry32), so a failing random case can be reproduced from its seed. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('splitEqually', () => {
  it('gives the leftover paise to the first members: 100.00 / 3 = 33.34, 33.33, 33.33', () => {
    expect(splitEqually(10000, ['a', 'b', 'c'])).toEqual([
      { member: 'a', amount: 3334 },
      { member: 'b', amount: 3333 },
      { member: 'c', amount: 3333 },
    ]);
  });

  it('hands out one leftover paisa per member: 100.01 / 3 = 33.34, 33.34, 33.33', () => {
    expect(amounts(splitEqually(10001, ['a', 'b', 'c']))).toEqual([3334, 3334, 3333]);
  });

  it('divides exactly when it can', () => {
    expect(amounts(splitEqually(9000, ['a', 'b', 'c']))).toEqual([3000, 3000, 3000]);
  });

  it('splits an amount smaller than the number of people: 0.01 / 3 = 0.01, 0, 0', () => {
    expect(amounts(splitEqually(1, ['a', 'b', 'c']))).toEqual([1, 0, 0]);
  });

  it('returns no shares for nobody', () => {
    expect(splitEqually(10000, [])).toEqual([]);
  });
});

describe('splitByPercentage', () => {
  it('uses the largest remainder: 100.01 at 33.33/33.33/33.34 = 33.33, 33.33, 33.35', () => {
    expect(
      splitByPercentage(10001, [
        { member: 'a', percentage: 33.33 },
        { member: 'b', percentage: 33.33 },
        { member: 'c', percentage: 33.34 },
      ]),
    ).toEqual([
      { member: 'a', amount: 3333, percentage: 33.33 },
      { member: 'b', amount: 3333, percentage: 33.33 },
      { member: 'c', amount: 3335, percentage: 33.34 },
    ]);
  });

  it('breaks equal remainders by input order', () => {
    const half = [
      { member: 'a', percentage: 50 },
      { member: 'b', percentage: 50 },
    ];
    expect(amounts(splitByPercentage(1, half))).toEqual([1, 0]);
    expect(amounts(splitByPercentage(3, half))).toEqual([2, 1]);
  });

  it('gives a 0% member nothing', () => {
    expect(
      amounts(
        splitByPercentage(1000, [
          { member: 'a', percentage: 100 },
          { member: 'b', percentage: 0 },
        ]),
      ),
    ).toEqual([1000, 0]);
  });
});

describe('splitExactly and computeShares', () => {
  it('takes exact amounts as given and drops any percentage', () => {
    expect(splitExactly([{ member: 'a', amount: 700, percentage: 70 }, { member: 'b', amount: 300 }])).toEqual([
      { member: 'a', amount: 700 },
      { member: 'b', amount: 300 },
    ]);
  });

  it('dispatches on the split type', () => {
    const splits = [
      { member: 'a', amount: 1, percentage: 25 },
      { member: 'b', amount: 2, percentage: 75 },
    ];
    expect(amounts(computeShares({ amount: 3, splitType: 'exact', splits }))).toEqual([1, 2]);
    expect(amounts(computeShares({ amount: 100, splitType: 'equal', splits }))).toEqual([50, 50]);
    expect(amounts(computeShares({ amount: 100, splitType: 'percentage', splits }))).toEqual([25, 75]);
  });

  it('rejects an unknown split type', () => {
    expect(() => computeShares({ amount: 100, splitType: 'shares', splits: [] })).toThrow('Unknown split type: shares');
  });
});

describe('getSplitError', () => {
  const a = 'a';
  const b = 'b';

  it.each([
    ['an empty list', { amount: 100, splitType: 'equal', splits: [] }, 'Choose at least one person to split with'],
    ['a missing list', { amount: 100, splitType: 'equal', splits: undefined }, 'Choose at least one person to split with'],
    [
      'the same person twice',
      { amount: 100, splitType: 'equal', splits: [{ member: a }, { member: a }] },
      'Each person can appear only once in a split',
    ],
    [
      'an exact share without an amount',
      { amount: 100, splitType: 'exact', splits: [{ member: a, amount: 100 }, { member: b }] },
      'Enter a valid amount for every person',
    ],
    [
      'a negative exact share',
      { amount: 100, splitType: 'exact', splits: [{ member: a, amount: 150 }, { member: b, amount: -50 }] },
      'Enter a valid amount for every person',
    ],
    [
      'a fractional exact share',
      { amount: 100, splitType: 'exact', splits: [{ member: a, amount: 99.5 }, { member: b, amount: 0.5 }] },
      'Enter a valid amount for every person',
    ],
    [
      'exact shares that fall short',
      { amount: 900, splitType: 'exact', splits: [{ member: a, amount: 400 }, { member: b, amount: 400 }] },
      'Shares are 1.00 short of the total',
    ],
    [
      'exact shares that exceed the total',
      { amount: 900, splitType: 'exact', splits: [{ member: a, amount: 500 }, { member: b, amount: 450 }] },
      'Shares exceed the total by 0.50',
    ],
    [
      'percentages that add up to 90',
      { amount: 100, splitType: 'percentage', splits: [{ member: a, percentage: 50 }, { member: b, percentage: 40 }] },
      'Percentages add up to 90%, they must add up to 100%',
    ],
    [
      'percentages that add up to 99.99',
      { amount: 100, splitType: 'percentage', splits: [{ member: a, percentage: 50 }, { member: b, percentage: 49.99 }] },
      'Percentages add up to 99.99%, they must add up to 100%',
    ],
  ])('reports %s', (_label, expense, message) => {
    expect(getSplitError(expense)).toBe(message);
  });

  it.each([[101], [-1], [33.333], [undefined], [null], ['abc']])('rejects the percentage %s', (percentage) => {
    expect(
      getSplitError({
        amount: 100,
        splitType: 'percentage',
        splits: [{ member: a, percentage }, { member: b, percentage: 50 }],
      }),
    ).toBe('Percentages must be between 0 and 100 with at most 2 decimals');
  });

  it.each([
    ['equal', { amount: 100, splitType: 'equal', splits: [{ member: a }, { member: b }] }],
    ['exact', { amount: 100, splitType: 'exact', splits: [{ member: a, amount: 100 }, { member: b, amount: 0 }] }],
    [
      'percentage',
      { amount: 100, splitType: 'percentage', splits: [{ member: a, percentage: 33.33 }, { member: b, percentage: 66.67 }] },
    ],
  ])('returns null for a valid %s split', (_type, expense) => {
    expect(getSplitError(expense)).toBeNull();
  });
});

describe('formatMinor', () => {
  it.each([
    [0, '0.00'],
    [5, '0.05'],
    [123450, '1,234.50'],
    [10_000_000, '1,00,000.00'],
    [-150, '-1.50'],
  ])('formats %i as %s', (minor, text) => {
    expect(formatMinor(minor)).toBe(text);
  });
});

describe('randomised splits (seed 20261221)', () => {
  /** n - 1 random cut points in [0, whole] turned into n non-negative parts that add up to whole. */
  const randomParts = (int, whole, count) => {
    const cuts = Array.from({ length: count - 1 }, () => int(whole + 1)).sort((x, y) => x - y);
    return [...cuts, whole].map((cut, index) => cut - (index === 0 ? 0 : cuts[index - 1]));
  };

  it('always produces non-negative whole-paise shares that add up exactly to the amount', () => {
    const random = seededRandom(20261221);
    const int = (n) => Math.floor(random() * n);

    for (let trial = 0; trial < 5000; trial += 1) {
      const amount = 1 + int(MAX_AMOUNT_MINOR);
      const members = Array.from({ length: 1 + int(50) }, (_, index) => `m${index}`);
      const splitType = SPLIT_TYPES[int(SPLIT_TYPES.length)];
      let splits = members.map((member) => ({ member }));
      if (splitType === 'exact') {
        const parts = randomParts(int, amount, members.length);
        splits = members.map((member, index) => ({ member, amount: parts[index] }));
      }
      if (splitType === 'percentage') {
        const basisPoints = randomParts(int, 10_000, members.length);
        splits = members.map((member, index) => ({ member, percentage: basisPoints[index] / 100 }));
      }
      const expense = { amount, splitType, splits };
      const label = `trial ${trial}: ${JSON.stringify(expense).slice(0, 200)}`;

      expect(getSplitError(expense), label).toBeNull();
      const shares = computeShares(expense);
      expect(shares.map((share) => share.member), label).toEqual(members);
      expect(shares.every((share) => Number.isInteger(share.amount) && share.amount >= 0), label).toBe(true);
      expect(total(shares), label).toBe(amount);
    }
  });
});
