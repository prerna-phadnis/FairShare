import { describe, expect, it } from 'vitest';
import { formatMoney, parseAmount } from './money.js';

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

/** `count` amounts in [0, 1e9] paise (up to 1,00,00,000.00), the same ones on every run. */
function randomAmounts(seed, count) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => Math.floor(random() * (1e9 + 1)));
}

/** "1234567" -> "1,234,567" */
const westernGroups = (digits) => digits.replace(/\B(?=(\d{3})+$)/g, ',');

/** "1234567" -> "12,34,567" */
const indianGroups = (digits) =>
  digits.length <= 3 ? digits : `${digits.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',')},${digits.slice(-3)}`;

/** The number in formatMoney's output: "₹1,00,000.99" -> "1,00,000.99", "JP¥1,250.50" -> "1,250.50". */
const amountIn = (formatted) => formatted.match(/[\d,]+\.\d{2}$/)[0];

describe('parseAmount: amounts it reads', () => {
  it.each([
    ['1,250.5', 125050],
    ['0.1', 10],
    ['1,00,000.99', 10000099],
  ])('reads %j as %i paise', (input, minor) => {
    expect(parseAmount(input)).toBe(minor);
  });

  it.each([
    ['1250', 125000],
    ['1,250', 125000],
    ['100,000', 10000000],
    ['1,00,000', 10000000],
    ['1,250,000', 125000000],
    ['12,50,000', 125000000],
    ['12,345,678', 1234567800],
    ['1,23,45,678', 1234567800],
  ])('reads the whole number %j, plain or grouped the Western or Indian way, as %i', (input, minor) => {
    expect(parseAmount(input)).toBe(minor);
  });

  it.each([
    ['.5', 50],
    ['.05', 5],
    ['12.', 1200],
    ['1,250.', 125000],
    ['12.5', 1250],
    ['12.50', 1250],
    ['12.05', 1205],
    ['0.01', 1],
  ])('reads %j (up to two decimals, either side of the point optional) as %i', (input, minor) => {
    expect(parseAmount(input)).toBe(minor);
  });

  it.each(['0', '0.00', '.0'])('reads %j as 0 (whether zero is allowed is up to the caller)', (input) => {
    expect(parseAmount(input)).toBe(0);
  });

  it.each([
    ['  1,250.50  ', 125050],
    ['\t42\n', 4200],
    ['\u00a0500\u00a0', 50000],
  ])('ignores the whitespace around %j', (input, minor) => {
    expect(parseAmount(input)).toBe(minor);
  });
});

describe('parseAmount: input it refuses', () => {
  it.each([
    ['12.345', 'three decimals'],
    ['0.001', 'three decimals'],
    ['-5', 'a minus sign'],
    ['-0', 'a minus sign'],
    ['+5', 'a plus sign'],
    ['1,2,3', 'commas in the wrong places'],
    ['1,0000', 'a group of four after a comma'],
    ['1,00', 'a last group of two'],
    ['1234,567', 'a first group of four'],
    [',100', 'a leading comma'],
    ['100,', 'a trailing comma'],
    ['1,,000', 'two commas in a row'],
    ['1,23,456,789', 'Indian and Western grouping mixed'],
    ['1,000.5,0', 'a comma after the point'],
    ['1 250', 'a space inside'],
    ['1, 250', 'a space after a comma'],
    ['12 .50', 'a space before the point'],
    ['1\u00a0250', 'a no-break space as the separator'],
    ['', 'nothing'],
    ['   ', 'only spaces'],
    ['.', 'just a point'],
    [',', 'just a comma'],
    ['1.2.3', 'two points'],
    ['₹5', 'a currency symbol'],
    ['5 ₹', 'a currency symbol after the number'],
    ['Rs. 5', 'a currency abbreviation'],
    ['abc', 'letters'],
    ['5e3', 'an exponent'],
    ['0x10', 'hexadecimal'],
    ['1_000', 'underscore separators'],
    ['Infinity', 'Infinity'],
    ['NaN', 'NaN'],
    ['１２', 'full-width digits'],
    ['५००', 'Devanagari digits'],
  ])('returns null for %j (%s)', (input) => {
    expect(parseAmount(input)).toBeNull();
  });

  it.each([
    ['a number', 1250],
    ['a fractional number', 12.5],
    ['NaN', NaN],
    ['null', null],
    ['undefined', undefined],
    ['an object that converts to "5"', { toString: () => '5' }],
  ])('returns null for %s instead of a string', (_label, input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('parseAmount: the largest amount it can hold exactly', () => {
  it.each(['90071992547409.91', '90,071,992,547,409.91', '9,00,71,99,25,47,409.91'])(
    'accepts %j, which is Number.MAX_SAFE_INTEGER paise',
    (input) => {
      expect(parseAmount(input)).toBe(Number.MAX_SAFE_INTEGER);
    },
  );

  it.each([
    ['one paisa more (90071992547409.92)', '90071992547409.92'],
    ['a whole number just past it (90071992547410)', '90071992547410'],
    ['a 400-digit number', '9'.repeat(400)],
  ])('returns null for %s rather than a rounded number', (_label, input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('parseAmount on random amounts (seed 20261221)', () => {
  it('reads back every amount written as a plain, Western-grouped or Indian-grouped decimal', () => {
    for (const minor of [0, 1, 99, 100, 99_999, 100_000, 1e9, ...randomAmounts(20261221, 2000)]) {
      const whole = String(Math.floor(minor / 100));
      const fraction = String(minor % 100).padStart(2, '0');
      for (const digits of [whole, westernGroups(whole), indianGroups(whole)]) {
        const input = `${digits}.${fraction}`;
        expect(parseAmount(input), input).toBe(minor);
      }
    }
  });
});

describe('formatMoney', () => {
  it.each([
    [10000099, 'INR', '₹1,00,000.99'],
    [125050, 'INR', '₹1,250.50'],
    [-125050, 'INR', '-₹1,250.50'],
    [-5, 'INR', '-₹0.05'],
    [5, 'INR', '₹0.05'],
    [0, 'INR', '₹0.00'],
    [125050, 'USD', '$1,250.50'],
    [125050, 'EUR', '€1,250.50'],
    [125050, 'JPY', 'JP¥1,250.50'],
    [100, 'JPY', 'JP¥1.00'],
  ])('formats %i in %s as %s', (minor, currency, text) => {
    expect(formatMoney(minor, currency)).toBe(text);
  });

  it('uses INR when no currency is given', () => {
    expect(formatMoney(10000099)).toBe('₹1,00,000.99');
  });

  it('formats amounts near the limit exactly, without going through a floating-point number', () => {
    // As a float, 90071992547409.01 becomes 90071992547409.015625, which would show as .02.
    const text = formatMoney(9_007_199_254_740_901);
    expect(text).toMatch(/^₹[\d,]+\.01$/);
    expect(parseAmount(amountIn(text))).toBe(9_007_199_254_740_901);
  });

  it.each([
    ['a fraction', 1.5],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['a numeric string', '100'],
    ['null', null],
    ['undefined', undefined],
    ['an integer past Number.MAX_SAFE_INTEGER', 2 ** 53],
  ])('throws a TypeError for %s', (_label, value) => {
    expect(() => formatMoney(value)).toThrow(TypeError);
  });
});

describe('formatMoney and parseAmount together', () => {
  it.each(['INR', 'USD', 'EUR', 'JPY'])('parseAmount reads back what formatMoney wrote in %s', (currency) => {
    for (const minor of [0, 1, 5, 99, 100, 125050, 10000099, 1_234_567_890, Number.MAX_SAFE_INTEGER]) {
      const text = formatMoney(minor, currency);
      expect(parseAmount(amountIn(text)), text).toBe(minor);
    }
  });

  it('parseAmount reads back random amounts formatted in INR (seed 20261221)', () => {
    for (const minor of randomAmounts(20261221, 1000)) {
      const text = formatMoney(minor);
      expect(parseAmount(amountIn(text)), text).toBe(minor);
    }
  });
});
