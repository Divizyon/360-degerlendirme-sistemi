// Server-only Supabase loader for the signed-in user's in-app reminder and
// period-start notifications (US 3.4.5 AC1, US 8.1.1 AC2).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { PARTICIPANT_RATER_TYPES } from "@/lib/rater-types";
import { createClient } from "@/lib/supabase/server";

import {
  loadMyReminderNotifications,
  summarizePendingAssignments,
  type NotificationKind,
  type RawReminderNotificationRow,
  type ReminderNotificationItem,
} from "./reminder-notifications";

function isSupportedNotificationKind(kind: string): kind is NotificationKind {
  return kind === "reminder" || kind === "period_started";
}

export async function getMyReminderNotifications(): Promise<
  ActionResult<ReminderNotificationItem[]>
> {
  await connection();

  let clientPromise: ReturnType<typeof createClient> | undefined;
  const getSupabase = () => (clientPromise ??= createClient());

  return loadMyReminderNotifications({
    async authorize() {
      const auth = await requireRole(ROLES, { supabase: await getSupabase() });
      if (!auth.ok) return { ok: false, message: auth.message };
      return { ok: true, userId: auth.user.id };
    },

    async fetchNotifications(userId: string): Promise<RawReminderNotificationRow[]> {
      const supabase = await getSupabase();
      const [
        { data: reminderRows, error: reminderError },
        { data: periodStartedRows, error: periodStartedError },
      ] = await Promise.all([
        supabase
          .schema("deg360")
          .from("notifications")
          .select("id, period_id, kind, remaining_count, created_at, read_at")
          .eq("user_id", userId)
          .eq("kind", "reminder")
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .schema("deg360")
          .from("notifications")
          .select("id, period_id, kind, remaining_count, created_at, read_at")
          .eq("user_id", userId)
          .eq("kind", "period_started")
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

      if (reminderError) {
        throw new Error(
          `Could not read notifications: ${reminderError.message}`,
        );
      }
      if (periodStartedError) {
        throw new Error(
          `Could not read notifications: ${periodStartedError.message}`,
        );
      }

      const rows = [...(reminderRows ?? []), ...(periodStartedRows ?? [])];
      if (rows.length === 0) return [];

      const periodIds = [...new Set(rows.map((row) => row.period_id))];
      const [
        { data: periodRows, error: periodsError },
        { data: assignmentRows, error: assignmentsError },
      ] = await Promise.all([
        supabase
          .schema("deg360")
          .from("periods")
          .select("id, title, status, ends_at")
          .in("id", periodIds),
        supabase
          .schema("deg360")
          .from("assignments")
          .select("period_id, rater_type, status")
          .eq("rater_id", userId)
          .is("removed_at", null)
          .in("period_id", periodIds),
      ]);

      if (periodsError) {
        throw new Error(`Could not read periods: ${periodsError.message}`);
      }
      if (assignmentsError) {
        throw new Error(`Could not read assignments: ${assignmentsError.message}`);
      }

      const periodById = new Map(
        (periodRows ?? []).map((period) => [period.id, period]),
      );

      const mappedAssignments = (assignmentRows ?? []).map((assignment) => ({
        periodId: assignment.period_id,
        raterType: assignment.rater_type,
        status: assignment.status,
      }));
      const allSummaryByPeriod = summarizePendingAssignments(mappedAssignments);
      const participantSummaryByPeriod = summarizePendingAssignments(
        mappedAssignments,
        PARTICIPANT_RATER_TYPES,
      );

      return rows.flatMap((row) => {
        if (!isSupportedNotificationKind(row.kind)) return [];
        const period = periodById.get(row.period_id);
        const assignmentSummary = (
          row.kind === "reminder" ? participantSummaryByPeriod : allSummaryByPeriod
        ).get(row.period_id);

        return [
          {
            id: row.id,
            periodId: row.period_id,
            periodTitle: period?.title ?? null,
            kind: row.kind,
            periodStatus: period?.status ?? null,
            endsAt: period?.ends_at ?? null,
            raterTypes: assignmentSummary ? assignmentSummary.raterTypes : [],
            pendingCount: assignmentSummary?.pendingCount ?? 0,
            remainingCount: row.remaining_count,
            createdAt: row.created_at,
            readAt: row.read_at,
          },
        ];
      });
    },
  });
}
