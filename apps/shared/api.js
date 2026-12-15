export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status = 0, code = '', details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(path, { token, body, headers, ...options } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('Could not connect to Tickets OK. Check your connection and try again.');
  }

  const raw = await response.text();
  const fallbackMessage = response.status === 429
    ? 'Too many requests. Please wait and try again.'
    : `Request failed (${response.status})`;
  let result = null;
  if (raw) {
    try {
      result = JSON.parse(raw);
    } catch {
      if (response.ok) throw new ApiError('The server returned an unexpected response.', response.status);
      const text = raw.trim();
      throw new ApiError(text && !/[<>]/.test(text) ? text : fallbackMessage, response.status);
    }
  }

  if (!response.ok) {
    throw new ApiError(result?.error?.message || fallbackMessage, response.status, result?.error?.code, result?.error?.details);
  }
  return result;
}
