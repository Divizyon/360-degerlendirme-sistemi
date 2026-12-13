// Shared return type for Server Actions (ADR-0013, question 3).
// Expected failures (not signed in, no permission, invalid form, conflict)
// come back as `ok: false` with a Turkish message the user can act on.
// Never put technical details (Supabase errors, table names) in `message`.
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };
