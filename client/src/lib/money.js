/**
 * Money in FairShare is always an integer number of minor units (paise/cents): 1,250.50 -> 125050.
 * Parsing works on the digit strings and integers only, so no amount ever passes through a
 * floating-point value such as 1250.5 (where 0.1 + 0.2 style errors could creep in).
 */

// The whole-number part: plain digits, or commas grouped the Western way (1,250,000)
// or the Indian way (12,50,000).
const PLAIN = /^\d+$/;
const WESTERN_GROUPS = /^\d{1,3}(?:,\d{3})+$/;
const INDIAN_GROUPS = /^\d{1,2}(?:,\d{2})*,\d{3}$/;

const AMOUNT = /^([\d,]*)(?:\.(\d*))?$/;

const isWellGrouped = (whole) => PLAIN.test(whole) || WESTERN_GROUPS.test(whole) || INDIAN_GROUPS.test(whole);

/**
 * Parse an amount typed by a person into minor units.
 *
 * Accepts "1250", "1,250.5", "1,00,000.99", "0.1", ".5" and "12." (surrounding spaces are ignored).
 * Returns null for anything else: more than 2 decimals ("12.345"), signs ("-5"), currency symbols,
 * misplaced commas ("1,2,3"), empty input, non-strings, or values too large to hold exactly.
 * "0" parses to 0: whether zero is allowed is up to the caller (an exact split share may be 0).
 *
 * @param {string} input
 * @returns {number | null}
 */
export function parseAmount(input) {
  if (typeof input !== 'string') return null;

  const match = AMOUNT.exec(input.trim());
  if (!match) return null;

  const [, whole, fraction = ''] = match;
  if (whole === '' && fraction === '') return null;
  if (fraction.length > 2) return null;
  if (whole !== '' && !isWellGrouped(whole)) return null;

  const major = Number(whole.replaceAll(',', '') || '0');
  const minor = major * 100 + Number(fraction.padEnd(2, '0'));
  // Past 2^53 integers stop being exact, so refuse rather than round.
  return Number.isSafeInteger(minor) ? minor : null;
}

const formatters = new Map();

function formatterFor(currency) {
  let formatter = formatters.get(currency);
  if (!formatter) {
    // Every currency, JPY included, is stored in hundredths by the API, so always show 2 decimals:
    // rounding them away would make shares look like they don't add up to the total.
    formatter = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatters.set(currency, formatter);
  }
  return formatter;
}

/**
 * Format minor units for display, e.g. formatMoney(10000099, 'INR') -> "₹1,00,000.99".
 *
 * @param {number} minor An integer number of paise/cents.
 * @param {string} [currency] ISO 4217 code, INR by default.
 */
export function formatMoney(minor, currency = 'INR') {
  if (!Number.isSafeInteger(minor)) {
    throw new TypeError(`formatMoney expects an integer number of minor units, got ${minor}`);
  }
  return formatterFor(currency).format(toDecimalString(minor));
}

/** The exact decimal string for minor units ("-1250.50"), built without dividing by 100. */
function toDecimalString(minor) {
  const digits = String(Math.abs(minor)).padStart(3, '0');
  return `${minor < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/**
 * Minor units as the text to put back in an amount box when editing: 125050 -> "1250.50",
 * 125000 -> "1250". No grouping or symbol, and parseAmount reads it back to the same number.
 */
export function toAmountInput(minor) {
  if (!Number.isSafeInteger(minor) || minor < 0) {
    throw new TypeError(`toAmountInput expects a non-negative integer number of minor units, got ${minor}`);
  }
  return toDecimalString(minor).replace(/\.00$/, '');
}
