import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { SESSION_TTL_SECONDS } from '../config/constants.js';
import { env, isTest } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { isObjectId } from '../utils/objectId.js';

/** 12 rounds costs a few hundred ms per hash; tests use the minimum so the suite stays fast. */
const BCRYPT_ROUNDS = isTest ? 4 : 12;

/**
 * Compared against when no account has the given email, so an unknown email takes as long as a
 * wrong password and response times don't reveal which emails are registered. Hashed with the
 * same cost as real passwords so the timings match in every environment.
 */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('fairshare-timing-equaliser', BCRYPT_ROUNDS);

const INVALID_CREDENTIALS = 'Incorrect email or password';

export async function register({ name, email, password }) {
  if (await User.exists({ email })) {
    throw ApiError.conflict('An account with this email already exists');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  // Two simultaneous sign-ups can both pass the check above; the unique index stops the second
  // and errorHandler turns its duplicate-key error into a 409.
  return User.create({ name, email, passwordHash });
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  // Always run bcrypt, even without a user, so both failures take the same time.
  const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !passwordMatches) throw ApiError.unauthorized(INVALID_CREDENTIALS);
  return user;
}

/** The account behind a session, or null if it has been deleted. */
export async function findUserById(userId) {
  if (!isObjectId(userId)) return null;
  return User.findById(userId);
}

export function createSessionToken(userId) {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(userId),
    expiresIn: SESSION_TTL_SECONDS,
  });
}
