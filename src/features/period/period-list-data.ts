// Reads the period list from Supabase.
// Kept thin: the rules live in load-period-list.ts, this file only connects
// them to the server client (the user's session, so RLS applies).
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requirePermission } from "@/lib/auth/guard";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import { createClient } from "@/lib/supabase/server";

import {
  loadPeriodList,
  type IterationRow,
  type LoadPeriodListDeps,
  type PeriodList,
  type PeriodRow,
} from "./load-period-list";
import type { SprintRow } from "./load-period-form-options";
import { toPeriodAuthorization } from "./period-access";
import {
  queryTeams,
  type SupabaseServerClient,
} from "./period-form-options";
import type { PeriodListFilters } from "./period-list-filters";
import { periodRound } from "./period-round-label";
import { periodStatusFilter } from "./period-status";
import { PERIOD_FORM_SOURCES } from "./schemas";

// Session and permission checks run through `lib/auth` (`requirePermission`).
// `DatabaseError` wraps Supabase query errors so their `code` is preserved.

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

/**
 * PostgREST `or` filter of the list's iteration: its periods and those without an iteration
 * (sprintless peer imports, PR #209 review 4). The id is a number, so it is safe in the filter.
 */
export function iterationOrSprintlessFilter(iterationId: number): string {
  return `iteration_id.eq.${Math.trunc(iterationId)},iteration_id.is.null`;
}

export async function getPeriodList(
  filters: PeriodListFilters,
): Promise<ActionResult<PeriodList>> {
  // The list depends on the signed-in user, so wait for a real request.
  // During `next build` prerendering stops here, outside the try/catch in
  // loadPeriodList (same reason as getPeriodFormOptions). The caller sits in
  // <Suspense>.
  await connection();
  return loadPeriodList(filters, createSupabaseDeps());
}

function createSupabaseDeps(): LoadPeriodListDeps {
  // Created on first use, so a failure here is caught inside loadPeriodList
  // and shown as the generic message.
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requirePermission("periods", "read", {
          supabase: await supabase(),
        }),
      );
    },

    async canUpdatePeriods() {
      // Used for both "Uzat" (US 1.4.2) and "Dönemi kapat" (US 1.4.3). Only decides
      // whether the buttons are shown, so a "no" is not logged as a denial
      // (CU-z8r3feamuj); the actions check, and log, on their own.
      return checkPermission("periods", "update", { supabase: await supabase() });
    },

    async listPeriods(filters) {
      let query = (await supabase())
        .schema("deg360")
        .from("periods")
        .select(
          "id, sprint_id, team_id, title, starts_at, ends_at, original_ends_at, source, status, result_status, round",
        );

      if (filters.iterationId !== undefined) {
        // A period without a sprint has no iteration (set_period_iteration fills it only from
        // the sprint): peer imports would match no iteration and vanish (PR #209 review 4), so
        // they are listed under every iteration.
        query = query.or(iterationOrSprintlessFilter(filters.iterationId));
      }
      if (filters.sprintId !== undefined) {
        query = query.eq("sprint_id", filters.sprintId);
      }
      if (filters.teamId !== undefined) {
        query = query.eq("team_id", filters.teamId);
      }
      if (filters.status !== undefined) {
        const columns = periodStatusFilter(filters.status);
        query = query.eq("status", columns.status);
        if (columns.result_status !== undefined) {
          query = query.eq("result_status", columns.result_status);
        }
      }

      const { data, error } = await query.order("starts_at", {
        ascending: false,
      });
      if (error) throw new DatabaseError(error);
      if (!Array.isArray(data)) throw new Error("Unexpected result: not a list");
      return data.map(readPeriodRow);
    },

    async listAssignmentStatuses(periodIds) {
      const client = await supabase();
      // Read in id chunks so the request URL stays short; each chunk page by page.
      const rows: {
        periodId: string;
        status: string;
        raterType: string;
        raterId: string | null;
        rateeId: string | null;
      }[] = [];
      for (let index = 0; index < periodIds.length; index += 100) {
        const chunk = periodIds.slice(index, index + 100);
        const page = await fetchAllPages(async (from, to) => {
          const { data, error } = await client
            .schema("deg360")
            .from("assignments")
            .select("period_id, status, rater_type, rater_id, ratee_id")
            .in("period_id", chunk)
            .is("removed_at", null)
            .order("id")
            .range(from, to);
          if (error) throw new DatabaseError(error);
          return data ?? [];
        });
        for (const row of page) {
          rows.push({
            periodId: row.period_id,
            status: row.status,
            raterType: row.rater_type,
            raterId: row.rater_id,
            rateeId: row.ratee_id,
          });
        }
      }
      return rows;
    },

    listIterations: async () => queryIterations(await supabase()),
    listSprints: async () => querySprintsWithIteration(await supabase()),
    listTeams: async () => queryTeams(await supabase()),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[getPeriodList]", error);
    },
  };
}

// Database types are not generated yet (src/types/database.ts), so the row's
// shape is checked here. A wrong shape throws and ends as the generic message.
const periodSourceSchema = z.enum(PERIOD_FORM_SOURCES);

function readPeriodRow(row: unknown): PeriodRow {
  if (typeof row !== "object" || row === null) {
    throw new Error("Unexpected period row: not an object");
  }
  const value = (key: string): unknown =>
    key in row ? (row as Record<string, unknown>)[key] : undefined;

  const id = value("id");
  const sprintId = value("sprint_id");
  const teamId = value("team_id");
  const title = value("title");
  const startsAt = value("starts_at");
  const endsAt = value("ends_at");
  const originalEndsAt = value("original_ends_at");
  const source = periodSourceSchema.safeParse(value("source"));
  const status = value("status");
  const resultStatus = value("result_status");

  if (
    typeof id === "string" &&
    isIdOrNull(sprintId) &&
    isIdOrNull(teamId) &&
    (title === null || typeof title === "string") &&
    typeof startsAt === "string" &&
    typeof endsAt === "string" &&
    typeof originalEndsAt === "string" &&
    source.success &&
    typeof status === "string" &&
    typeof resultStatus === "string"
  ) {
    return {
      id,
      sprintId,
      teamId,
      title,
      startsAt,
      endsAt,
      originalEndsAt,
      source: source.data,
      status,
      resultStatus,
      // round is not in the generated types yet (divizyon-veri 20261221170000); a missing value counts as 1.
      round: periodRound({ round: typeof value("round") === "number" ? (value("round") as number) : null }),
    };
  }
  throw new Error("Unexpected period row shape");
}

async function queryIterations(
  supabase: SupabaseServerClient,
): Promise<IterationRow[]> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("iterations")
    .select("id, name, starts_on, ends_on")
    .order("starts_on", { ascending: false });
  if (error) throw new DatabaseError(error);
  if (!Array.isArray(data)) throw new Error("Unexpected iterations result: not a list");
  return data.map((row) => {
    if (
      typeof row === "object" &&
      row !== null &&
      "id" in row &&
      "name" in row &&
      "starts_on" in row &&
      "ends_on" in row &&
      typeof row.id === "number" &&
      Number.isSafeInteger(row.id) &&
      typeof row.name === "string" &&
      typeof row.starts_on === "string" &&
      typeof row.ends_on === "string"
    ) {
      return {
        id: row.id,
        name: row.name,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
      };
    }
    throw new Error("Unexpected iteration row shape");
  });
}

async function querySprintsWithIteration(
  supabase: SupabaseServerClient,
): Promise<SprintRow[]> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("sprints")
    .select("id, name, starts_on, ends_on, iteration_id")
    .order("starts_on", { ascending: true });
  if (error) throw new DatabaseError(error);
  if (!Array.isArray(data)) throw new Error("Unexpected sprints result: not a list");
  return data.map((row) => {
    if (
      typeof row === "object" &&
      row !== null &&
      "id" in row &&
      "name" in row &&
      typeof row.id === "number" &&
      Number.isSafeInteger(row.id) &&
      typeof row.name === "string"
    ) {
      const startsOn = "starts_on" in row ? row.starts_on : null;
      const endsOn = "ends_on" in row ? row.ends_on : null;
      const iterationId = "iteration_id" in row ? row.iteration_id : null;
      if (
        (startsOn === null || typeof startsOn === "string") &&
        (endsOn === null || typeof endsOn === "string") &&
        isIdOrNull(iterationId)
      ) {
        return {
          id: row.id,
          name: row.name,
          startsOn,
          endsOn,
          iterationId,
        };
      }
    }
    throw new Error("Unexpected sprint row shape");
  });
}

function isIdOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value));
}
