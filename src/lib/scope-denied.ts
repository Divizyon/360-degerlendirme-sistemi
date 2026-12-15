// Scope denial log shared by pages that show one person's own data (US 6.1.1, US 6.2.1).
// The person has the role, but asked for a period outside their own list: the denial
// is written to deg360.audit_log once, with reason "forbidden".
// Imports lib/auth helpers and does not change them (lib/auth stays as it is).
import "server-only";

import { periodIdForLog, recordAccessDenied, writeAccessDenied } from "@/lib/auth/access-denied";
import type { ServerClient } from "@/lib/auth/guard";

/**
 * Writes one "forbidden" denial for `resource`. The period id is logged only when it
 * is a valid uuid (otherwise null). A failed write goes to `logError` and never throws.
 */
export async function recordScopeDenied(
  client: ServerClient,
  resource: string,
  periodId: unknown,
  logError?: (error: unknown) => void,
): Promise<void> {
  await recordAccessDenied(
    {
      logAccessDenied: (entry) => writeAccessDenied(client, entry),
      logError,
    },
    { resource, reason: "forbidden", periodId: periodIdForLog(periodId) },
  );
}
