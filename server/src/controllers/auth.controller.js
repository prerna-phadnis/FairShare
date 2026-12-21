import { AUTH_COOKIE, SESSION_TTL_SECONDS } from '../config/constants.js';
import { isProduction } from '../config/env.js';
import * as authService from '../services/auth.service.js';
import { ApiError } from '../utils/ApiError.js';

/** Setting and clearing must use the same options, or the browser keeps the old cookie. */
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: isProduction, path: '/' };

function startSession(res, user) {
  // Express takes maxAge in milliseconds and sends Max-Age in seconds.
  res.cookie(AUTH_COOKIE, authService.createSessionToken(user.id), {
    ...cookieOptions,
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
}

function endSession(res) {
  res.clearCookie(AUTH_COOKIE, cookieOptions);
}

export async function register(req, res) {
  const user = await authService.register(req.validated.body);
  startSession(res, user);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const user = await authService.login(req.validated.body);
  startSession(res, user);
  res.json({ user });
}

export function logout(_req, res) {
  endSession(res);
  res.status(204).end();
}

export async function me(req, res) {
  const user = await authService.findUserById(req.userId);
  if (!user) {
    // The token is valid but the account is gone: drop the cookie so the client stops sending it.
    endSession(res);
    throw ApiError.unauthorized();
  }
  res.json({ user });
}
