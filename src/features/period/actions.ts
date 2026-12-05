"use server";

// Server Actions for periods. Kept thin: the rules live in create-period.ts,
// this file only connects them to Supabase (server client, RLS applies).
import "server-only";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

import {
  createPeriod,
  type CreatePeriodDeps,
  type CreatePeriodResult,
  type NewPeriodRow,
} from "./create-period";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import { readUserId } from "./session-user";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** The parts of a Supabase/Postgres error we keep. `code` must survive (e.g. "23505"). */
type SupabaseError = { message: string; code?: string };

class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: SupabaseError) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

export async function createPeriodAction(
  input: unknown,
): Promise<CreatePeriodResult> {
  const result = await createPeriod(input, createSupabaseDeps());
  if (result.ok) {
    // The list must show the new draft without a manual reload (US 1.1.2 AC5,
    // ADR-0013 Server Action step 4). In a Server Action this also drops the
    // client router's copy of a /donemler visit made earlier in the session.
    revalidatePath(PERIOD_LIST_PATH);
  }
  return result;
}

function createSupabaseDeps(): CreatePeriodDeps {
  // Created on first use, so a failure here is caught inside createPeriod
  // and shown as the generic message instead of crashing the page.
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return {
    async getUserId() {
      return readUserId(await (await supabase()).auth.getClaims());
    },

    async canCreatePeriod() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .rpc("has_permission", {
          p_app: "degerlendirme",
          p_resource: "periods",
          p_action: "create",
        });
      if (error) throw new DatabaseError(error);
      return data === true;
    },

    async findOpenPeriod(sprintId, teamId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("id")
        .eq("sprint_id", sprintId)
        .eq("team_id", teamId)
        .in("status", ["draft", "active"])
        .limit(1)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data === null ? null : { id: readId(data) };
    },

    async insertPeriod(row: NewPeriodRow) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .insert(row)
        .select("id")
        .single();
      if (error) throw new DatabaseError(error);
      return { id: readId(data) };
    },

    now: () => new Date(),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[createPeriodAction]", error);
    },
  };
}

/** Database types are not generated yet (src/types/database.ts), so check the shape here. */
function readId(row: unknown): string {
  if (
    typeof row === "object" &&
    row !== null &&
    "id" in row &&
    typeof row.id === "string"
  ) {
    return row.id;
  }
  throw new Error("Unexpected row shape: missing string id");
}
