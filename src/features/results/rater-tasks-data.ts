// Reads whom each participant of a team evaluates in a period, for the person detail of the team
// detail "Atamalar" tab (Efe rev43). Task status only: no responses or scores are read. A separate
// small read so getOverallCompletion stays as it is; on any error the detail shows counts only.
import "server-only";

import { connection } from "next/server";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import { requireRole } from "@/lib/auth/guard";

import { groupRaterTasks, type RaterTasksByUser } from "./rater-tasks";

/** `periodId` may be several periods (049: every evaluation of a program period). */
export async function getRaterTasks(
  periodId: string | readonly string[],
  raterIds: readonly string[],
): Promise<RaterTasksByUser> {
  await connection();
  const periodIds = typeof periodId === "string" ? [periodId] : [...periodId];
  if (raterIds.length === 0 || periodIds.length === 0) return {};

  try {
    const auth = await requireRole(["program_ekibi"], {
      audit: { resource: "completion_page", periodId: periodIds[0] },
    });
    if (!auth.ok) return {};
    const { supabase } = auth;

    const rows = await fetchAllPages(async (from, to) => {
      const { data, error } = await supabase
        .schema("deg360")
        .from("assignments")
        .select("rater_id, ratee_id, rater_type, status")
        .in("period_id", periodIds)
        .in("rater_id", [...raterIds])
        .is("removed_at", null)
        .order("id")
        .range(from, to);
      if (error) throw new Error(`Could not read rater tasks: ${error.message}`);
      return data ?? [];
    });

    const rateeIds = [...new Set(rows.map((row) => row.ratee_id))];
    const names: Record<string, string> = {};
    if (rateeIds.length > 0) {
      const { data: users, error } = await supabase
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .in("id", rateeIds);
      if (error) throw new Error(`Could not read ratee names: ${error.message}`);
      for (const user of users ?? []) names[user.id] = `${user.name} ${user.surname}`.trim();
    }

    return groupRaterTasks(
      rows.map((row) => ({
        raterId: row.rater_id,
        rateeId: row.ratee_id,
        raterType: row.rater_type,
        status: row.status,
      })),
      names,
    );
  } catch (error) {
    console.error("[getRaterTasks]", error);
    return {};
  }
}
