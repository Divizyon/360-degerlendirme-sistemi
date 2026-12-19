// Server-only Supabase adapter for reading the signed-in user's assigned evaluations.
import "server-only";

import { cache } from "react";
import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import {
  loadAssignedEvaluations,
  type AssignedEvaluationsSummary,
  type DbAssignmentStatus,
  type DbPeriodStatus,
  type DbRaterType,
  type RawAssignmentRow,
} from "./assigned-evaluations";
import { withDraftProgress } from "./load-draft-progress";

type PeriodRow = {
  id: string;
  title: string | null;
  status: DbPeriodStatus;
  ends_at: string;
  starts_at: string | null;
};

type AssignmentRow = {
  id: string;
  rater_id: string | null;
  ratee_id: string;
  rater_type: DbRaterType;
  status: DbAssignmentStatus;
  period_id: string;
  removed_at: string | null;
  completed_at: string | null;
};

export const getAssignedEvaluations = cache(
  async function getAssignedEvaluations(): Promise<
    ActionResult<AssignedEvaluationsSummary>
  > {
    // Per-request data (session + DB): wait for a real request under cacheComponents.
    await connection();

    let clientPromise: ReturnType<typeof createClient> | undefined;
    const getSupabase = () => (clientPromise ??= createClient());

    return loadAssignedEvaluations({
      async authorize() {
        const auth = await requireRole(ROLES, { supabase: await getSupabase() });
        if (!auth.ok) return { ok: false, message: auth.message };
        return { ok: true, userId: auth.user.id };
      },

      async fetchAssignmentsForRater(userId: string): Promise<RawAssignmentRow[]> {
        const supabase = await getSupabase();

        const assignmentsResult = await supabase
          .schema("deg360")
          .from("assignments")
          .select("id, rater_id, ratee_id, rater_type, status, period_id, removed_at, completed_at")
          .eq("rater_id", userId)
          .is("removed_at", null);

        if (assignmentsResult.error) {
          throw new Error(`Could not read assignments: ${assignmentsResult.error.message}`);
        }

        const assignments = (assignmentsResult.data ?? []) as AssignmentRow[];
        if (assignments.length === 0) return [];

        const periodIds = [...new Set(assignments.map((row) => row.period_id))];
        const rateeIds = [...new Set(assignments.map((row) => row.ratee_id))];

        const [periodsResult, usersResult] = await Promise.all([
          supabase
            .schema("deg360")
            .from("periods")
            .select("id, title, status, ends_at, starts_at")
            .in("id", periodIds)
            // Imported periods (inventory, past peer answers) have no form to fill.
            .eq("source", "system")
            .neq("status", "draft"),
          supabase
            .schema("ortak")
            .from("users")
            .select("id, name, surname")
            .in("id", rateeIds),
        ]);

        if (periodsResult.error) {
          throw new Error(`Could not read periods: ${periodsResult.error.message}`);
        }
        if (usersResult.error) {
          throw new Error(`Could not read users: ${usersResult.error.message}`);
        }

        const periodsById = new Map<string, PeriodRow>();
        for (const period of (periodsResult.data ?? []) as PeriodRow[]) {
          periodsById.set(period.id, period);
        }

        const userNamesById = new Map<string, string>();
        for (const user of usersResult.data ?? []) {
          userNamesById.set(user.id, `${user.name} ${user.surname}`.trim());
        }

        const rows: RawAssignmentRow[] = [];
        for (const assignment of assignments) {
          const period = periodsById.get(assignment.period_id);
          // Draft (or inaccessible) periods are excluded (AC5).
          if (!period) continue;

          rows.push({
            id: assignment.id,
            raterId: assignment.rater_id,
            rateeId: assignment.ratee_id,
            rateeName: userNamesById.get(assignment.ratee_id) ?? null,
            raterType: assignment.rater_type,
            status: assignment.status,
            removedAt: assignment.removed_at,
            periodId: period.id,
            periodTitle: period.title,
            periodStatus: period.status,
            periodEndsAt: period.ends_at,
            periodStartsAt: period.starts_at,
            completedAt: assignment.completed_at,
          });
        }

        return withDraftProgress(supabase, rows);
      },
    });
  },
);
