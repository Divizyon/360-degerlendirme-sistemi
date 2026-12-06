// Server-only Supabase adapter for reading the signed-in user's assigned evaluations.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentUser } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  loadAssignedEvaluations,
  type AssignedEvaluationsSummary,
  type DbAssignmentStatus,
  type DbPeriodStatus,
  type DbRaterType,
  type RawAssignmentRow,
} from "./assigned-evaluations";

type PeriodRow = {
  id: string;
  title: string | null;
  status: DbPeriodStatus;
  ends_at: string;
};

type AssignmentRow = {
  id: string;
  rater_id: string | null;
  ratee_id: string;
  rater_type: DbRaterType;
  status: DbAssignmentStatus;
  period_id: string;
  removed_at: string | null;
};

export async function getAssignedEvaluations(): Promise<
  ActionResult<AssignedEvaluationsSummary>
> {
  // Per-request data (session + DB): wait for a real request under cacheComponents.
  await connection();

  let clientPromise: ReturnType<typeof createClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadAssignedEvaluations({
    async getCurrentUser() {
      const supabase = await getSupabase();
      return getCurrentUser(supabase);
    },

    async fetchAssignmentsForRater(userId: string): Promise<RawAssignmentRow[]> {
      const supabase = await getSupabase();

      const assignmentsResult = await supabase
        .schema("deg360")
        .from("assignments")
        .select("id, rater_id, ratee_id, rater_type, status, period_id, removed_at")
        .eq("rater_id", userId)
        .is("removed_at", null);

      if (assignmentsResult.error) {
        throw new Error(`Could not read assignments: ${assignmentsResult.error.message}`);
      }

      const assignments = (assignmentsResult.data ?? []) as AssignmentRow[];
      if (assignments.length === 0) return [];

      const periodIds = [...new Set(assignments.map((row) => row.period_id))];
      const rateeIds = [...new Set(assignments.map((row) => row.ratee_id))];
      const pendingIds = assignments
        .filter((row) => row.status === "pending")
        .map((row) => row.id);

      const [periodsResult, usersResult, responsesResult] = await Promise.all([
        supabase
          .schema("deg360")
          .from("periods")
          .select("id, title, status, ends_at")
          .in("id", periodIds)
          .neq("status", "draft"),
        supabase
          .schema("ortak")
          .from("users")
          .select("id, name, surname")
          .in("id", rateeIds),
        pendingIds.length > 0
          ? supabase
              .schema("deg360")
              .from("responses")
              .select("assignment_id")
              .in("assignment_id", pendingIds)
          : Promise.resolve({ data: [] as { assignment_id: string }[], error: null }),
      ]);

      if (periodsResult.error) {
        throw new Error(`Could not read periods: ${periodsResult.error.message}`);
      }
      if (usersResult.error) {
        throw new Error(`Could not read users: ${usersResult.error.message}`);
      }
      if (responsesResult.error) {
        throw new Error(`Could not read responses: ${responsesResult.error.message}`);
      }

      const periodsById = new Map<string, PeriodRow>();
      for (const period of (periodsResult.data ?? []) as PeriodRow[]) {
        periodsById.set(period.id, period);
      }

      const userNamesById = new Map<string, string>();
      for (const user of usersResult.data ?? []) {
        userNamesById.set(user.id, `${user.name} ${user.surname}`.trim());
      }

      const draftAssignmentIds = new Set<string>();
      for (const response of responsesResult.data ?? []) {
        draftAssignmentIds.add(response.assignment_id);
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
          hasDraftResponses: draftAssignmentIds.has(assignment.id),
          periodId: period.id,
          periodTitle: period.title,
          periodStatus: period.status,
          periodEndsAt: period.ends_at,
        });
      }

      return rows;
    },
  });
}
