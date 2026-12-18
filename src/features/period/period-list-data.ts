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
  type LoadPeriodListDeps,
  type PeriodList,
  type PeriodRow,
} from "./load-period-list";
import { toPeriodAuthorization } from "./period-access";
import {
  querySprints,
  queryTeams,
  type SupabaseServerClient,
} from "./period-form-options";
import type { PeriodListFilters } from "./period-list-filters";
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
          "id, sprint_id, team_id, title, starts_at, ends_at, original_ends_at, source, status, result_status",
        );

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
      const rows: { periodId: string; status: string }[] = [];
      for (let index = 0; index < periodIds.length; index += 100) {
        const chunk = periodIds.slice(index, index + 100);
        const page = await fetchAllPages(async (from, to) => {
          const { data, error } = await client
            .schema("deg360")
            .from("assignments")
            .select("period_id, status")
            .in("period_id", chunk)
            .is("removed_at", null)
            .order("id")
            .range(from, to);
          if (error) throw new DatabaseError(error);
          return data ?? [];
        });
        for (const row of page) rows.push({ periodId: row.period_id, status: row.status });
      }
      return rows;
    },

    listSprints: async () => querySprints(await supabase()),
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
    };
  }
  throw new Error("Unexpected period row shape");
}

function isIdOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value));
}
