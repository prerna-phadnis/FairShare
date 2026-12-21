import mongoose from 'mongoose';
import { isProduction } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

/** Translate known error types into a consistent { error: { message, details? } } response. */
function normalise(err) {
  if (err instanceof ApiError) return err;

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return ApiError.badRequest('Validation failed', details);
  }
  if (err instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`Invalid value for ${err.path}`);
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'value';
    return ApiError.conflict(`That ${field} is already in use`);
  }
  // Errors raised by express.json()
  if (err?.type === 'entity.parse.failed') return ApiError.badRequest('Request body is not valid JSON');
  if (err?.type === 'entity.too.large') return new ApiError(413, 'Request body is too large');

  return null;
}

// Express recognises error handlers by their four arguments, so `_next` must stay.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const known = normalise(err);
  if (!known) {
    console.error(`[${req.method} ${req.originalUrl}]`, err);
  }

  const status = known?.status ?? 500;
  const body = {
    error: {
      message: known?.message ?? 'Something went wrong on our side. Please try again.',
      ...(known?.details && { details: known.details }),
      ...(!known && !isProduction && { debug: err?.message }),
    },
  };
  res.status(status).json(body);
}
