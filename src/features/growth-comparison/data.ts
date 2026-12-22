// Supabase reads for the growth comparison page. Kept thin: the rules are in load-growth-comparison.ts.
// Normal server client with the user's session, so RLS applies (no admin client, AGENTS.md section 6).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { check, lazyClient, logTo } from "@/features/results/supabase-deps";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";

import { COMPARED_RATER_TYPES, type ComparedRaterType, type TypeScoreRow } from "./comparison";
import { GROWTH_VIEWER_ROLES } from "./dataset";
import { loadGrowthPage, type GrowthPageData } from "./load-growth-comparison";
import type { GrowthSearchParams } from "./selection";

/** Ids per request: a long id list in the URL is refused by the server. */
export const IDS_PER_REQUEST = 100;

const STORED_TYPES = COMPARED_RATER_TYPES.filter((type) => type !== "program_team");

/** Runs the query for each chunk of ids and joins the rows. */
async function inChunks<Id, Row>(
  ids: readonly Id[],
  read: (chunk: Id[]) => Promise<readonly Row[]>,
): Promise<Row[]> {
  const chunks: Id[][] = [];
  for (let start = 0; start < ids.length; start += IDS_PER_REQUEST) chunks.push(ids.slice(start, start + IDS_PER_REQUEST));
  return (await Promise.all(chunks.map(read))).flat();
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

function isComparedType(value: string): value is ComparedRaterType {
  return (COMPARED_RATER_TYPES as readonly string[]).includes(value);
}

export async function getGrowthPageData(searchParams: GrowthSearchParams): Promise<ActionResult<GrowthPageData>> {
  // Per-request data (session + database): wait for a real request under cacheComponents.
  await connection();

  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return loadGrowthPage(searchParams, {
    async authorize() {
      const auth = await requireRole(GROWTH_VIEWER_ROLES, {
        supabase: await supabase(),
        audit: { resource: "growth_comparison_page" },
      });
      return auth.ok ? { ok: true } : { ok: false, message: auth.message };
    },

    async readRows() {
      const db = await deg360();
      // Same periods as the sprint results page (team-results/data.ts): published, no inventories.
      const periodRows = await fetchAllPages(
        async (from, to) =>
          check(
            await db
              .from("periods")
              .select("id, sprint_id, team_id")
              .eq("result_status", "published")
              .not("source", "in", "(baseline_inventory,end_inventory)")
              .not("sprint_id", "is", null)
              .not("team_id", "is", null)
              .order("id")
              .range(from, to),
          ) ?? [],
      );
      const periods = periodRows.flatMap((row) =>
        row.sprint_id === null || row.team_id === null
          ? []
          : [{ id: row.id, sprintId: row.sprint_id, teamId: row.team_id }],
      );
      const periodIds = periods.map((period) => period.id);

      const program = await ortak();
      const [iterations, sprints, teams, totals, overall, hiddenPeers] = await Promise.all([
        program.from("iterations").select("id, name, starts_on, ends_on").then(check),
        inChunks(unique(periods.map((period) => period.sprintId)), async (ids) =>
          check(await program.from("sprints").select("id, name, iteration_id, starts_on").in("id", ids)) ?? [],
        ),
        inChunks(unique(periods.map((period) => period.teamId)), async (ids) =>
          check(await program.from("squads").select("id, name").in("id", ids)) ?? [],
        ),
        inChunks(periodIds, async (ids) =>
          check(await db.from("period_results").select("period_id, total_score, scored_count").in("period_id", ids)) ?? [],
        ),
        inChunks(periodIds, (ids) =>
          fetchAllPages(
            async (from, to) =>
              check(
                await db
                  .from("participant_type_scores")
                  .select("period_id, participant_id, score")
                  .in("period_id", ids)
                  .is("evaluation_type", null)
                  .order("id")
                  .range(from, to),
              ) ?? [],
          ),
        ),
        inChunks(periodIds, (ids) =>
          fetchAllPages(
            async (from, to) =>
              check(
                await db
                  .from("participant_results")
                  .select("period_id, participant_id")
                  .in("period_id", ids)
                  .eq("rater_type", "teammate")
                  .is("rater_id", null)
                  .eq("hidden_by_threshold", true)
                  .order("id")
                  .range(from, to),
              ) ?? [],
          ),
        ),
      ]);
      const people = await inChunks(unique(overall.map((row) => row.participant_id)), async (ids) =>
        check(await program.from("users").select("id, name, surname").in("id", ids)) ?? [],
      );

      return {
        iterations: (iterations ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          startsOn: row.starts_on,
          endsOn: row.ends_on,
        })),
        sprints: sprints.map((row) => ({
          id: row.id,
          name: row.name,
          iterationId: row.iteration_id,
          startsOn: row.starts_on,
        })),
        teams,
        people: people.map((row) => ({ id: row.id, name: `${row.name} ${row.surname}`.trim() })),
        periods,
        periodTotals: totals.map((row) => ({
          periodId: row.period_id,
          totalScore: row.total_score === null ? null : Number(row.total_score),
          scoredCount: row.scored_count,
        })),
        overallScores: overall.map((row) => ({
          periodId: row.period_id,
          participantId: row.participant_id,
          score: Number(row.score),
        })),
        hiddenPeers: hiddenPeers.map((row) => ({ periodId: row.period_id, participantId: row.participant_id })),
      };
    },

    async readCompetencyScores(periodIds, participantIds) {
      const db = await deg360();
      const rows = await inChunks(periodIds, (ids) =>
        fetchAllPages(async (from, to) => {
          let query = db
            .from("participant_results")
            .select("period_id, participant_id, competency_id, rater_type, avg_score, hidden_by_threshold")
            .in("period_id", ids)
            .is("rater_id", null)
            .not("competency_id", "is", null);
          if (participantIds) query = query.in("participant_id", [...participantIds]);
          return check(await query.order("id").range(from, to)) ?? [];
        }),
      );
      return rows.flatMap((row) => {
        if (row.competency_id === null || (row.rater_type !== null && !isComparedType(row.rater_type))) return [];
        return [
          {
            periodId: row.period_id,
            participantId: row.participant_id,
            competencyId: row.competency_id,
            raterType: row.rater_type,
            score: row.avg_score === null ? null : Number(row.avg_score),
            hidden: row.hidden_by_threshold,
          },
        ];
      });
    },

    async readTypeScores(periodIds, participantIds) {
      const db = await deg360();
      const rows = await inChunks(periodIds, (ids) =>
        fetchAllPages(async (from, to) => {
          let query = db
            .from("participant_type_scores")
            .select("period_id, participant_id, evaluation_type, score")
            .in("period_id", ids)
            .in("evaluation_type", STORED_TYPES);
          if (participantIds) query = query.in("participant_id", [...participantIds]);
          return check(await query.order("id").range(from, to)) ?? [];
        }),
      );
      return rows.flatMap((row): TypeScoreRow[] => {
        const type = STORED_TYPES.find((stored) => stored === row.evaluation_type);
        return type ? [{ periodId: row.period_id, participantId: row.participant_id, type, score: Number(row.score) }] : [];
      });
    },

    async readCompetencies(ids) {
      return inChunks(ids, async (chunk) =>
        check(await (await deg360()).from("competencies").select("id, name").in("id", chunk)) ?? [],
      );
    },

    now: () => new Date(),
    logError: logTo("getGrowthPageData"),
  });
}
