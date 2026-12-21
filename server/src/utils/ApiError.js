/** An error that is safe to show to the client: it carries an HTTP status and optional field details. */
export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }

  static badRequest(message, details) {
    return new ApiError(400, message, details);
  }

  /** A 400 for a single field, shaped like the validation middleware's output. */
  static invalidField(field, message) {
    return new ApiError(400, 'Validation failed', [{ field, message }]);
  }

  static unauthorized(message = 'Please log in to continue') {
    return new ApiError(401, message);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, message);
  }

  static conflict(message) {
    return new ApiError(409, message);
  }
}
