import jwt from 'jsonwebtoken';
import { AUTH_COOKIE } from '../config/constants.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/** Require a valid session cookie; exposes the user's id as req.userId. */
export function requireAuth(req, _res, next) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) throw ApiError.unauthorized();

  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    req.userId = payload.sub;
  } catch {
    throw ApiError.unauthorized('Your session has expired, please log in again');
  }
  next();
}
