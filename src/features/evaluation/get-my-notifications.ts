// Server-only Supabase loader for the signed-in user's in-app reminder
// notifications (US 3.4.5 AC1).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import {
  loadMyReminderNotifications,
  type RawReminderNotificationRow,
  type ReminderNotificationItem,
} from "./reminder-notifications";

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
      const { data: notificationRows, error: notificationsError } = await supabase
        .schema("deg360")
        .from("notifications")
        .select("id, period_id, remaining_count, created_at, read_at")
        .eq("user_id", userId)
        .eq("kind", "reminder")
        .order("created_at", { ascending: false })
        .limit(10);

      if (notificationsError) {
        throw new Error(
          `Could not read notifications: ${notificationsError.message}`,
        );
      }

      const rows = notificationRows ?? [];
      if (rows.length === 0) return [];

      const periodIds = [...new Set(rows.map((row) => row.period_id))];
      const { data: periodRows, error: periodsError } = await supabase
        .schema("deg360")
        .from("periods")
        .select("id, title")
        .in("id", periodIds);

      if (periodsError) {
        throw new Error(`Could not read periods: ${periodsError.message}`);
      }

      const periodTitleById = new Map<string, string | null>(
        (periodRows ?? []).map((p) => [p.id, p.title]),
      );

      return rows.map((row) => ({
        id: row.id,
        periodId: row.period_id,
        periodTitle: periodTitleById.get(row.period_id) ?? null,
        remainingCount: row.remaining_count,
        createdAt: row.created_at,
        readAt: row.read_at,
      }));
    },
  });
}
