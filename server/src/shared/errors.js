export class AppError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
}
export function errorHandler(error, req, res, next) { // eslint-disable-line no-unused-vars
  if (error?.code === 11000) {
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'A record with that unique value already exists' } });
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request data' } });
  }
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: { code: error.code || 'INTERNAL_ERROR', message: status >= 500 ? 'Internal server error' : error.message, ...(error.details ? { details: error.details } : {}) } });
}
