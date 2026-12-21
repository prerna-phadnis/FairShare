/**
 * Client-side checks that mirror server/src/validators/auth.validators.js and common.js, with the
 * same messages, so people see a problem before the request and the server agrees afterwards.
 * Each validator returns { field: message } for the fields that fail (an empty object when all pass).
 */
import { ApiError } from '../api/client.js';
import { CURRENCIES, LIMITS, MAX_MEMBERS_PER_GROUP } from './constants.js';

const GENERIC_MESSAGE = 'Something went wrong. Please try again.';

// The pattern Zod 4's z.email() uses (zod/v4/core/regexes.js), so both sides accept the same addresses.
const EMAIL_PATTERN =
  /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

const dropEmpty = (errors) => Object.fromEntries(Object.entries(errors).filter(([, message]) => message));

export function emailError(value = '') {
  const email = value.trim();
  if (!email) return 'Email is required';
  if (!EMAIL_PATTERN.test(email)) return 'Enter a valid email address';
  if (email.length > LIMITS.emailMax) return 'Email is too long';
  return undefined;
}

/** A trimmed text value with a length range, phrased like the server's text() helper. */
export function textError(label, value = '', { min = 1, max }) {
  const text = value.trim();
  if (!text) return `${label} is required`;
  if (text.length < min) return `${label} must be at least ${min} characters`;
  if (text.length > max) return `${label} must be at most ${max} characters`;
  return undefined;
}

export function newPasswordError(password = '') {
  if (!password) return 'Password is required';
  if (password.length < LIMITS.passwordMin) return `Password must be at least ${LIMITS.passwordMin} characters`;
  if (password.length > LIMITS.passwordMax) return `Password must be at most ${LIMITS.passwordMax} characters`;
  if (!/[A-Za-z]/.test(password)) return 'Password must contain a letter';
  if (!/\d/.test(password)) return 'Password must contain a number';
  return undefined;
}

export function validateLogin({ email, password }) {
  return dropEmpty({
    email: emailError(email),
    password: password ? undefined : 'Password is required',
  });
}

export function validateRegister({ name, email, password }) {
  return dropEmpty({
    name: textError('Name', name, { min: LIMITS.userNameMin, max: LIMITS.userNameMax }),
    email: emailError(email),
    password: newPasswordError(password),
  });
}

/** Member names are compared like the server does: trimmed and case-insensitive. */
export const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Why `name` can't join the list of new members, or undefined if it can (server/src/validators/
 * group.validators.js). The creator is added by the server under their account name, so typing
 * your own name is pointed out rather than sent (the server would silently drop it).
 *
 * @param {string} name
 * @param {{ members: string[], ownName?: string }} context Names already in the list; the user's name.
 */
export function memberNameError(name, { members, ownName }) {
  const trimmed = name.trim();
  if (!trimmed) return 'Member name is required';
  if (trimmed.length > LIMITS.memberNameMax) return `Member name must be at most ${LIMITS.memberNameMax} characters`;
  if (ownName && sameName(trimmed, ownName.slice(0, LIMITS.memberNameMax))) return "You're added to the group automatically";
  const existing = members.find((member) => sameName(member, trimmed));
  if (existing) return `${existing} is already in the list`;
  if (members.length >= MAX_MEMBERS_PER_GROUP - 1) return `A group can have at most ${MAX_MEMBERS_PER_GROUP} members`;
  return undefined;
}

function membersError(members) {
  if (members.length > MAX_MEMBERS_PER_GROUP - 1) return `A group can have at most ${MAX_MEMBERS_PER_GROUP} members`;
  if (new Set(members.map((member) => member.trim().toLowerCase())).size !== members.length) {
    return 'Member names must be unique';
  }
  return undefined;
}

/** The Edit group form: only name and description can change. */
export function validateGroupDetails({ name, description = '' }) {
  return dropEmpty({
    name: textError('Group name', name, { max: LIMITS.groupNameMax }),
    description:
      description.trim().length > LIMITS.groupDescriptionMax
        ? `Description must be at most ${LIMITS.groupDescriptionMax} characters`
        : undefined,
  });
}

/** The New group form: { name, description, currency, members: string[] }. */
export function validateGroup({ name, description = '', currency, members = [] }) {
  return dropEmpty({
    name: textError('Group name', name, { max: LIMITS.groupNameMax }),
    description:
      description.trim().length > LIMITS.groupDescriptionMax
        ? `Description must be at most ${LIMITS.groupDescriptionMax} characters`
        : undefined,
    currency: CURRENCIES.includes(currency) ? undefined : `Currency must be one of ${CURRENCIES.join(', ')}`,
    members: membersError(members),
  });
}

/**
 * Split an ApiError into messages for the form's fields and one message for the form as a whole.
 * The server reports fields as paths ("members.2"), so only the first segment is used. Details for
 * fields the form doesn't have, and errors without details (401, 409, 429…), become `formError`.
 * Anything that isn't an ApiError (a bug, or a response that broke the API's contract) gets a
 * general message: its own text ("Cannot destructure…") means nothing to the person using the app.
 *
 * @param {unknown} error
 * @param {string[]} fields The form's field names.
 */
export function apiErrorsToForm(error, fields) {
  if (!(error instanceof ApiError)) {
    console.error(error);
    return { fieldErrors: {}, formError: GENERIC_MESSAGE };
  }

  const fieldErrors = {};
  const leftover = [];
  for (const { field, message } of error?.details ?? []) {
    const name = field?.split('.')[0];
    if (name && fields.includes(name)) fieldErrors[name] ??= message;
    else leftover.push(message);
  }

  let formError = null;
  if (leftover.length > 0) formError = leftover.join(' ');
  else if (Object.keys(fieldErrors).length === 0) formError = error.message || GENERIC_MESSAGE;
  return { fieldErrors, formError };
}
