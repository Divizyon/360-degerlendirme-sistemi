// Converts a `lib/auth` guard result into the plain authorization value used by
// pure period rule modules, keeping them free of `server-only` and Supabase types.

import type { AuthResult } from "@/lib/auth/guard";

export type PeriodAuthorization =
  | { ok: true; userId: string }
  | { ok: false; message: string };

export function toPeriodAuthorization(auth: AuthResult): PeriodAuthorization {
  if (!auth.ok) {
    return { ok: false, message: auth.message };
  }
  return { ok: true, userId: auth.user.id };
}
