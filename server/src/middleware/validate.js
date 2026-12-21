import { ApiError } from '../utils/ApiError.js';

const toDetails = (error) =>
  error.issues.map((issue) => ({ field: issue.path.join('.') || null, message: issue.message }));

/**
 * Validate and normalise request input with Zod schemas, e.g. validate({ body: schema }).
 * Parsed values land on req.validated (Express 5 makes req.query read-only), and unknown
 * body fields are stripped, so clients cannot set things like `owner` or `createdBy`.
 */
export const validate = (schemas) => (req, _res, next) => {
  req.validated ??= {};
  for (const [source, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      throw ApiError.badRequest('Validation failed', toDetails(result.error));
    }
    req.validated[source] = result.data;
  }
  next();
};
