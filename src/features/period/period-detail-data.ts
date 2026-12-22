// Reads the period management page (/donemler/[periodId]).
// The assignments come from the existing loader (role check, period id check,
// "Süresi geçti" rule); this file only adds the period's dates, names and the
// `periods:update` check for the action buttons. Read only.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import type { Database } from "@/types/database";
import { checkPermission } from "@/lib/auth/guard";

import type { PeriodAssignmentItem } from "./load-period-assignments";
import { getPeriodAssignmentsData } from "./period-assignments-data";
import { PERIOD_DETAIL_MESSAGES } from "./period-detail";
import { readRound } from "./period-round-label";
import { ASSIGNMENT_MESSAGES } from "./period-messages";
import { toPeriodListStatus, type PeriodListStatus } from "./period-status";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export type PeriodDetailData = {
  period: {
    id: string;
    title: string | null;
    sprintId: number | null;
    sprintName: string | null;
    teamName: string | null;
    teamId: number | null;
    /** Semester (`ortak.iterations`) of the period, for the back link and the subtitle. */
    iteration: { id: number; name: string } | null;
    startsAt: string;
    endsAt: string;
    originalEndsAt: string;
    source: string;
    status: PeriodListStatus;
    /** "2. değerlendirme" inside the sprint + squad + type (deg360.periods.round). Missing = 1. */
    round?: number;
    /** How many evaluations the same sprint + squad + type has; the round is shown only above 1. */
    roundCount?: number;
  };
  /** Active (not removed) tasks of the period, with names and visible status. */
  assignments: PeriodAssignmentItem[];
  /** periods:update: "Süreyi uzat" and "Dönemi kapat" (same check as the period list). */
  canUpdatePeriods: boolean;
  /** periods:delete: "Sil" on a draft period (task 048). Missing = false. */
  canDeletePeriods?: boolean;
};

export async function getPeriodDetailData(
  periodId: string,
): Promise<ActionResult<PeriodDetailData>> {
  // Per-user data: wait for a real request (see period-form-options.ts).
  await connection();

  // Role check, id check and not-found come from the assignment loader.
  const assignmentResult = await getPeriodAssignmentsData(periodId, undefined);
  if (!assignmentResult.ok) return assignmentResult;
  const { period: loadedPeriod, assignments } = assignmentResult.data;

  try {
    const supabase = createLazyClient();
    const client = await supabase();
    const [{ data, error }, canUpdatePeriods, canDeletePeriods] = await Promise.all([
      client
        .schema("deg360")
        .from("periods")
        .select(
          "id, title, sprint_id, team_id, iteration_id, starts_at, ends_at, original_ends_at, source, status, result_status, round",
        )
        .eq("id", loadedPeriod.id)
        .maybeSingle(),
      // Only decides whether buttons are shown; the actions check on their own.
      checkPermission("periods", "update", { supabase: client }),
      checkPermission("periods", "delete", { supabase: client }),
    ]);
    if (error) throw new DatabaseError(error);
    if (!data) return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };

    const [sprintName, teamName, iterationName, roundCount] = await Promise.all([
      data.sprint_id === null ? null : queryName(client, "sprints", data.sprint_id),
      data.team_id === null ? null : queryName(client, "squads", data.team_id),
      data.iteration_id === null ? null : queryName(client, "iterations", data.iteration_id),
      data.sprint_id === null || data.team_id === null
        ? 1
        : countRounds(client, data.sprint_id, data.team_id, data.source),
    ]);

    return {
      ok: true,
      data: {
        period: {
          id: data.id,
          title: data.title,
          sprintId: data.sprint_id,
          sprintName,
          teamName,
          teamId: data.team_id,
          iteration:
            data.iteration_id === null || iterationName === null
              ? null
              : { id: data.iteration_id, name: iterationName },
          startsAt: data.starts_at,
          endsAt: data.ends_at,
          originalEndsAt: data.original_ends_at,
          source: data.source,
          status: toPeriodListStatus(data.status, data.result_status),
          round: readRound(data),
          roundCount,
        },
        assignments,
        canUpdatePeriods,
        canDeletePeriods,
      },
    };
  } catch (error) {
    // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
    console.error("[getPeriodDetailData]", error);
    return { ok: false, message: PERIOD_DETAIL_MESSAGES.loadFailed };
  }
}

/** Evaluations of the same sprint + squad + type (RLS applies; the page is for program_ekibi, who sees them all). */
async function countRounds(
  client: Awaited<ReturnType<ReturnType<typeof createLazyClient>>>,
  sprintId: number,
  teamId: number,
  source: Database["deg360"]["Enums"]["period_source"],
): Promise<number> {
  const { count, error } = await client
    .schema("deg360")
    .from("periods")
    .select("id", { count: "exact", head: true })
    .eq("sprint_id", sprintId)
    .eq("team_id", teamId)
    .eq("source", source);
  if (error) throw new DatabaseError(error);
  return count ?? 1;
}

async function queryName(
  client: Awaited<ReturnType<ReturnType<typeof createLazyClient>>>,
  table: "sprints" | "squads" | "iterations",
  id: number,
): Promise<string | null> {
  const { data, error } = await client.schema("ortak").from(table).select("name").eq("id", id).maybeSingle();
  if (error) throw new DatabaseError(error);
  return data?.name ?? null;
}
