// Reads a draft period and the sprint/team lists for the edit page (US 1.1.3).
// Kept thin: the rules live in load-period-for-edit.ts, this file only
// connects them to the server client (the user's session, so RLS applies).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { isRaterType } from "@/lib/rater-types";

import {
  loadPeriodForEdit,
  type LoadPeriodForEditDeps,
  type PeriodForEdit,
  type PeriodForEditRow,
} from "./load-period-for-edit";
import { toPeriodAuthorization } from "./period-access";
import {
  queryActiveTeamMemberCounts,
  querySprints,
  queryTeams,
} from "./period-form-options";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export async function getPeriodForEdit(
  periodId: string,
): Promise<ActionResult<PeriodForEdit>> {
  // The data depends on the signed-in user, so wait for a real request.
  // During `next build` prerendering stops here, outside the try/catch in
  // loadPeriodForEdit (same reason as getPeriodFormOptions). The caller sits
  // in <Suspense>.
  await connection();
  return loadPeriodForEdit(periodId, createSupabaseDeps());
}

function createSupabaseDeps(): LoadPeriodForEditDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      // Opening the edit page needs the same permission as saving it.
      return toPeriodAuthorization(
        await requirePermission("periods", "update", { supabase: await supabase() }),
      );
    },

    async getPeriod(periodId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select(
          "id, source, sprint_id, team_id, starts_at, ends_at, status, assignment_rater_types, peer_count",
        )
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data === null ? null : readPeriodForEditRow(data);
    },

    listSprints: async () => querySprints(await supabase()),
    listTeams: async () => queryTeams(await supabase()),
    listTeamMemberCounts: async () => queryActiveTeamMemberCounts(await supabase()),

    async countActiveAssignments(periodId) {
      const { count, error } = await (await supabase())
        .schema("deg360")
        .from("assignments")
        .select("id", { count: "exact", head: true })
        .eq("period_id", periodId)
        .is("removed_at", null);
      if (error) throw new DatabaseError(error);
      return count ?? 0;
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[getPeriodForEdit]", error);
    },
  };
}

// Database types are not generated yet (src/types/database.ts), so the row's
// shape is checked here. A wrong shape throws and ends as the generic message.
function readPeriodForEditRow(row: unknown): PeriodForEditRow {
  if (typeof row !== "object" || row === null) {
    throw new Error("Unexpected period row: not an object");
  }
  const value = (key: string): unknown =>
    key in row ? (row as Record<string, unknown>)[key] : undefined;

  const id = value("id");
  const sprintId = value("sprint_id");
  const teamId = value("team_id");
  const startsAt = value("starts_at");
  const endsAt = value("ends_at");
  const status = value("status");
  const source = value("source");
  const assignmentRaterTypes = value("assignment_rater_types");
  const peerCount = value("peer_count");

  if (
    typeof id === "string" &&
    isIdOrNull(sprintId) &&
    isIdOrNull(teamId) &&
    typeof startsAt === "string" &&
    typeof endsAt === "string" &&
    typeof status === "string" &&
    typeof source === "string" &&
    Array.isArray(assignmentRaterTypes) &&
    assignmentRaterTypes.every(
      (item) => typeof item === "string" && isRaterType(item),
    ) &&
    typeof peerCount === "number" &&
    Number.isSafeInteger(peerCount)
  ) {
    return {
      id,
      source,
      sprintId,
      teamId,
      startsAt,
      endsAt,
      status,
      assignmentRaterTypes,
      peerCount,
    };
  }
  throw new Error("Unexpected period row shape");
}

function isIdOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value));
}
