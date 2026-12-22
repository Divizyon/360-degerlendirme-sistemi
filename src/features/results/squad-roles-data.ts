// Reads participants' squad roles for the team detail page (Efe rev41). See squad-roles.ts:
// the column exists only in the local database, so any error (e.g. the column is missing)
// returns no roles and the page carries on without badges.
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";

import { toSquadRoleMap, type SquadRole } from "./squad-roles";

type QueryResponse = { data: unknown; error: { message: string; code?: string } | null };

/** `ortak.users` with a column the generated types do not have yet. */
type UntypedUsersTable = {
  select(columns: string): { in(column: string, values: readonly string[]): PromiseLike<QueryResponse> };
};

export async function getSquadRoles(userIds: readonly string[]): Promise<Record<string, SquadRole>> {
  await connection();
  if (userIds.length === 0) return {};

  try {
    const auth = await requireRole(["program_ekibi"]);
    if (!auth.ok) return {};

    const users = auth.supabase.schema("ortak").from("users") as unknown as UntypedUsersTable;
    const { data, error } = await users.select("id, squad_role").in("id", userIds);
    if (error) {
      // Expected outside the local database (no squad_role column): no roles, no error page.
      console.warn("[getSquadRoles] squad roles not read:", error.code ?? error.message);
      return {};
    }
    return toSquadRoleMap(data);
  } catch (error) {
    console.error("[getSquadRoles]", error);
    return {};
  }
}
