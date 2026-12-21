import { rateLimit } from 'express-rate-limit';
import { isTest } from '../config/env.js';

const tooMany = (message) => ({ error: { message } });

/** Brute-force protection for login/register: only failed attempts count. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => isTest,
  message: tooMany('Too many failed attempts, please try again in 15 minutes'),
});

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => isTest,
  message: tooMany('Too many requests, please slow down'),
});
