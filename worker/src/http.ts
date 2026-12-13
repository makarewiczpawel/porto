/**
 * Błędy API w tym samym kształcie co w backendzie FastAPI:
 *   {"error": {"code": "ITEM_NOT_FOUND", "message": "...", "details": {...}}}
 * Frontend ma jedno miejsce do obsługi porażek i nie wie, który backend odpowiada.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
  body() {
    return { error: { code: this.code, message: this.message, details: this.details } };
  }
}

export const badRequest = (code: string, message: string, details: Record<string, unknown> = {}) =>
  new ApiError(400, code, message, details);
export const unauthorized = (code = 'UNAUTHORIZED', message = 'Wymagane zalogowanie.') => new ApiError(401, code, message);
export const forbidden = (code: string, message: string, details: Record<string, unknown> = {}) =>
  new ApiError(403, code, message, details);
export const notFound = (code: string, message: string, details: Record<string, unknown> = {}) =>
  new ApiError(404, code, message, details);
export const conflict = (code: string, message: string, details: Record<string, unknown> = {}) =>
  new ApiError(409, code, message, details);
export const unprocessable = (code: string, message: string, details: Record<string, unknown> = {}) =>
  new ApiError(422, code, message, details);
export const tooMany = (code: string, message: string, details: Record<string, unknown> = {}) =>
  new ApiError(429, code, message, details);

export const validationError = (fields: unknown[]) =>
  new ApiError(422, 'VALIDATION_ERROR', 'Nieprawidłowe dane wejściowe.', { fields });
