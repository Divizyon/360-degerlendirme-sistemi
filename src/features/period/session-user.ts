// Reads the signed-in user's id from `supabase.auth.getClaims()` without
// mistaking a transient auth or network outage for "not signed in".
// Kept pure (no `server-only`, no database or cookies) so it can be unit tested.

import {
  AuthInvalidJwtError,
  isAuthError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
} from "@supabase/supabase-js";

// 400 is broad on its own (an unrelated 400 `AuthError` would also be treated
// as "not signed in"), which is safe here only because `getClaims()` produces
// 400 exclusively for session or refresh-token failures (`AuthInvalidJwtError`,
// invalid or expired refresh token).
const INVALID_SESSION_STATUSES = new Set([400, 401, 403]);

export type ClaimsResult = {
  data: { claims: { sub?: unknown } } | null;
  error: unknown;
};

/**
 * Returns the signed-in user's id (`claims.sub`), or `null` when there is no
 * valid session. Re-throws transient or unknown errors so the caller logs them
 * and shows a generic message instead of asking the user to sign in.
 */
export function readUserId(result: ClaimsResult): string | null {
  const { data, error } = result;

  if (error) {
    if (isInvalidSessionError(error)) return null;
    throw error;
  }

  const sub = typeof data?.claims.sub === "string" ? data.claims.sub.trim() : "";
  return sub.length > 0 ? sub : null;
}

function isInvalidSessionError(error: unknown): boolean {
  if (isAuthRetryableFetchError(error)) return false;

  // `@supabase/auth-js` (re-exported by `@supabase/supabase-js`) exports
  // `isAuthSessionMissingError`, `isAuthRetryableFetchError` and `isAuthError`,
  // while `AuthInvalidJwtError` has no `is*` helper of its own.
  if (
    isAuthSessionMissingError(error) ||
    error instanceof AuthInvalidJwtError ||
    (isAuthError(error) && error.name === "AuthInvalidJwtError")
  ) {
    return true;
  }

  return (
    isAuthError(error) &&
    typeof error.status === "number" &&
    INVALID_SESSION_STATUSES.has(error.status)
  );
}
