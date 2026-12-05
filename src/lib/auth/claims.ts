// Reads the signed-in person's id from the result of supabase.auth.getClaims().
// getClaims() returns every failure as { data: null, error }, including
// temporary ones (network outage, Supabase 5xx). Only a missing or invalid
// session means "signed out"; anything else is thrown so it is logged and the
// person sees a general error instead of "please sign in" (ADR-0013).
// Pure (no server-only, no cookies) so it can be unit tested.
import {
  AuthInvalidJwtError,
  isAuthError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
} from "@supabase/supabase-js";

// getClaims() uses 400 only for session or refresh-token failures
// (AuthInvalidJwtError, invalid or expired refresh token), so 400 is safe here.
const INVALID_SESSION_STATUSES = new Set([400, 401, 403]);

export type ClaimsResult = {
  data: { claims: { sub?: unknown } } | null;
  error: unknown;
};

/**
 * Returns claims.sub, or null when there is no valid session.
 * Throws temporary and unknown errors.
 */
export function readUserId({ data, error }: ClaimsResult): string | null {
  if (error) {
    if (isInvalidSessionError(error)) return null;
    throw error;
  }

  const sub = typeof data?.claims.sub === "string" ? data.claims.sub.trim() : "";
  return sub.length > 0 ? sub : null;
}

function isInvalidSessionError(error: unknown): boolean {
  if (isAuthRetryableFetchError(error)) return false;

  // AuthInvalidJwtError has no is* helper; the name check also covers a copy
  // of the class from another bundle.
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
