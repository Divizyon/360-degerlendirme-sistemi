// Server-only: period, sprint and team names of the evaluations a tab already lists (the caller's own, RLS applies).
import "server-only";

import { connection } from "next/server";

import { check, lazyClient, logTo } from "@/features/results/supabase-deps";
import { readRound } from "@/features/period/period-round-label";

import type { FeedbackScopePeriod } from "./feedback-scope";

/** Empty on a read error: the page keeps working without the choice. */
export async function getFeedbackScopePeriods(periodIds: readonly string[]): Promise<FeedbackScopePeriod[]> {
  if (periodIds.length === 0) return [];
  await connection();
  const supabase = lazyClient();
  try {
    const db = await supabase();
    const ortak = db.schema("ortak");
    const rows =
      check(
        await db
          .schema("deg360")
          .from("periods")
          .select("id, iteration_id, sprint_id, team_id, round")
          .in("id", [...periodIds]),
      ) ?? [];
    const ids = (values: (number | null)[]) => [...new Set(values.filter((id): id is number => id !== null))];
    const [iterations, sprints, teams] = await Promise.all([
      ortak.from("iterations").select("id, name, starts_on").in("id", ids(rows.map((row) => row.iteration_id))).then(check),
      ortak.from("sprints").select("id, name, starts_on").in("id", ids(rows.map((row) => row.sprint_id))).then(check),
      ortak.from("squads").select("id, name").in("id", ids(rows.map((row) => row.team_id))).then(check),
    ]);
    const dated = (list: { id: number; name: string; starts_on: string }[] | null) =>
      new Map((list ?? []).map((row) => [row.id, { id: row.id, name: row.name, startsOn: row.starts_on }]));
    const iterationById = dated(iterations);
    const sprintById = dated(sprints);
    const teamById = new Map((teams ?? []).map((row) => [row.id, row]));
    const find = <T,>(map: Map<number, T>, id: number | null) => (id === null ? null : (map.get(id) ?? null));
    return rows.map((row) => ({
      id: row.id,
      iteration: find(iterationById, row.iteration_id),
      sprint: find(sprintById, row.sprint_id),
      team: find(teamById, row.team_id),
      round: readRound(row),
    }));
  } catch (error) {
    logTo("getFeedbackScopePeriods")(error);
    return [];
  }
}
