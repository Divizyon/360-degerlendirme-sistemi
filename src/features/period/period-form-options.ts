// Reads the sprint and team lists for the period form from Supabase.
// Kept thin: the rules live in load-period-form-options.ts, this file only
// connects them to the server client (the user's session, so RLS applies).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  loadPeriodFormOptions,
  type LoadPeriodFormOptionsDeps,
  type PeriodFormOptions,
  type SprintRow,
  type TeamRow,
} from "./load-period-form-options";
import { toPeriodAuthorization } from "./period-access";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** The parts of a Supabase/Postgres error we keep. */
type SupabaseError = { message: string; code?: string };

class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: SupabaseError) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

export async function getPeriodFormOptions(): Promise<ActionResult<PeriodFormOptions>> {
  // The lists depend on the signed-in user, so wait for a real request.
  // During `next build` prerendering stops here, outside the try/catch in
  // loadPeriodFormOptions; otherwise cookies() rejects inside it and the
  // prerender bail-out is logged as an error. The caller sits in <Suspense>.
  await connection();
  return loadPeriodFormOptions(createSupabaseDeps());
}

function createSupabaseDeps(): LoadPeriodFormOptionsDeps {
  // Created on first use, so a failure here is caught inside
  // loadPeriodFormOptions and shown as the generic message.
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requirePermission("periods", "create", {
          supabase: await supabase(),
        }),
      );
    },

    listSprints: async () => querySprints(await supabase()),
    listTeams: async () => queryTeams(await supabase()),
    listTeamMemberCounts: async () => queryActiveTeamMemberCounts(await supabase()),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[getPeriodFormOptions]", error);
    },
  };
}

/** All sprints from `ortak.sprints`. Also used by the period list (period-list-data.ts). */
export async function querySprints(
  supabase: SupabaseServerClient,
): Promise<SprintRow[]> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("sprints")
    .select("id, name, starts_on, ends_on")
    .order("starts_on", { ascending: false });
  if (error) throw new DatabaseError(error);
  return readRows(data, readSprintRow);
}

/** All teams from `ortak.squads`. Also used by the period list (period-list-data.ts). */
export async function queryTeams(
  supabase: SupabaseServerClient,
): Promise<TeamRow[]> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("squads")
    .select("id, name")
    .order("name");
  if (error) throw new DatabaseError(error);
  return readRows(data, readTeamRow);
}

/** Active `uye` member counts per squad from `ortak.squad_members`. */
export async function queryActiveTeamMemberCounts(
  supabase: SupabaseServerClient,
): Promise<Readonly<Record<number, number>>> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("squad_members")
    .select("squad_id")
    .eq("member_role", "uye")
    .is("left_on", null);
  if (error) throw new DatabaseError(error);

  const counts: Record<number, number> = {};
  for (const row of data ?? []) {
    counts[row.squad_id] = (counts[row.squad_id] ?? 0) + 1;
  }
  return counts;
}

// Database types are not generated yet (src/types/database.ts), so each row's
// shape is checked here. A wrong shape throws and ends as the generic message.

function readRows<T>(data: unknown, readRow: (row: unknown) => T): T[] {
  if (!Array.isArray(data)) throw new Error("Unexpected result: not a list");
  return data.map(readRow);
}

function readTeamRow(row: unknown): TeamRow {
  return readIdAndName(row);
}

function readIdAndName(row: unknown): { id: number; name: string } {
  if (
    typeof row === "object" &&
    row !== null &&
    "id" in row &&
    "name" in row &&
    typeof row.id === "number" &&
    Number.isSafeInteger(row.id) &&
    typeof row.name === "string"
  ) {
    return { id: row.id, name: row.name };
  }
  throw new Error("Unexpected row shape: expected numeric id and text name");
}

function readSprintRow(row: unknown): SprintRow {
  const { id, name } = readIdAndName(row);
  const startsOn =
    typeof row === "object" && row !== null && "starts_on" in row
      ? row.starts_on
      : undefined;
  if (startsOn !== null && typeof startsOn !== "string") {
    throw new Error("Unexpected row shape: starts_on must be a date or null");
  }
  const endsOn =
    typeof row === "object" && row !== null && "ends_on" in row
      ? row.ends_on
      : undefined;
  if (endsOn !== undefined && endsOn !== null && typeof endsOn !== "string") {
    throw new Error("Unexpected row shape: ends_on must be a date or null");
  }
  return { id, name, startsOn, endsOn: endsOn ?? null };
}
