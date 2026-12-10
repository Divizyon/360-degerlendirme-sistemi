// Shared server-only Supabase helpers for period actions and data loaders.
import "server-only";

import { rowHoldsRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** The parts of a Supabase/Postgres error we keep. `code` must survive (e.g. "23505"). */
export type SupabaseError = { message: string; code?: string };

export class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: SupabaseError) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

/**
 * Created on first use, so a failure while creating the client is caught inside
 * the rule module's try/catch and shown as the generic message.
 */
export function createLazyClient(): () => Promise<SupabaseServerClient> {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}

/**
 * Active user ids holding a non-expired `program_ekibi` role (`app_id = 'degerlendirme'`).
 * Shared by period assignment loading and automatic assignment generation.
 */
export async function queryActiveProgramTeamUserIds(
  client: SupabaseServerClient,
): Promise<string[]> {
  const { data, error } = await client
    .schema("ortak")
    .from("user_roles")
    .select("user_id, expires_at, roles(key, app_id)");
  if (error) throw new DatabaseError(error);

  const now = new Date();
  const roleUserIds = new Set<string>();
  for (const row of data) {
    const role = Array.isArray(row.roles) ? (row.roles[0] ?? null) : row.roles;
    if (
      rowHoldsRole(
        { expires_at: row.expires_at, roles: role },
        "program_ekibi",
        now,
      )
    ) {
      roleUserIds.add(row.user_id);
    }
  }
  if (roleUserIds.size === 0) return [];

  const { data: activeUsers, error: usersError } = await client
    .schema("ortak")
    .from("users")
    .select("id")
    .in("id", [...roleUserIds])
    .eq("is_active", true);
  if (usersError) throw new DatabaseError(usersError);

  return activeUsers.map((row) => row.id);
}
