/**
 * The API stores every expense and settlement date as midnight UTC of the chosen day
 * ("2026-12-21T00:00:00.000Z"). Showing them in the viewer's time zone would move them to the
 * day before anywhere west of UTC, so they are always read and formatted in UTC.
 */

const pad = (number) => String(number).padStart(2, '0');

const DATE_INPUT = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-02-28" yes; "2026-02-30" no (Date would roll it over to March). */
function isRealDate(value) {
  if (typeof value !== 'string' || !DATE_INPUT.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Today as the person sees it, in <input type="date"> form ("2026-12-21"): the default and the max. */
export function todayInputValue(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A stored date as an <input type="date"> value: its UTC day. */
export function toDateInputValue(iso) {
  return new Date(iso).toISOString().slice(0, 10);
}

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "21 Dec 2026" for a stored date. */
export function formatDate(iso) {
  return dateFormatter.format(new Date(iso));
}

/**
 * Why a date typed in a form can't be used, or undefined. Mirrors the API's pastOrPresentDate
 * (server/src/validators/common.js), comparing "YYYY-MM-DD" strings, which sort like dates.
 */
export function dateInputError(value, today = todayInputValue()) {
  if (!isRealDate(value)) return 'Enter a valid date';
  if (value > today) return 'Date cannot be in the future';
  if (value < '2000-01-01') return 'Date must be in the year 2000 or later';
  return undefined;
}
