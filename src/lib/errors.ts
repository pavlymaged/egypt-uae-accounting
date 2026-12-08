import type { PostgrestError } from '@supabase/supabase-js';

export function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  const message = typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : String(error);
  return /failed to fetch|networkerror|load failed|network request failed/i.test(message);
}

/**
 * The sign-in service itself refused the app or failed (a wrong or unusable API key answers 401, a server problem 5xx).
 * That is a setup or service problem, not a wrong-password answer, so the sign-in screen must not call it one.
 */
export function isSignInServiceError(error: { status?: number; message?: string } | null): boolean {
  if (!error) return false;
  if (error.status === 401 || (typeof error.status === 'number' && error.status >= 500)) return true;
  return /api key/i.test(error.message ?? '');
}

export function isUniqueViolation(error: PostgrestError | null, constraint?: string): boolean {
  if (!error) return false;
  if (error.code !== '23505') return false;
  if (!constraint) return true;
  return `${error.message} ${error.details ?? ''}`.includes(constraint);
}

export function isLastSuperAdminError(error: { message?: string } | null): boolean {
  return Boolean(error?.message && /at least one active super admin/i.test(error.message));
}
