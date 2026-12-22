// Reads the baseline inventory results page from Supabase (US 2.1.2, T2.1.2-1;
// BUGRA-UI-02). Kept thin: the rules live in inventory-results.ts. Uses the
// server client with the user's session, so RLS applies (no admin client,
// AGENTS.md section 6). Section scores come from the database
// (get_inventory_section_progress), not from this code (AC5).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { check, lazyClient, logTo, sessionDeps } from "@/features/results/supabase-deps";

import {
  INVENTORY_SOURCES,
  loadInventoryResults,
  type InventoryQuery,
  type InventoryResultsPage,
} from "./inventory-results";

/** Ids per request: a long id list in the URL is refused by the server. */
const IDS_PER_REQUEST = 100;

export async function getInventoryResultsPage(query: InventoryQuery): Promise<ActionResult<InventoryResultsPage>> {
  // Per-request data (session + database): wait for a real request under cacheComponents.
  await connection();

  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  // The rows are checked with Zod in inventory-results.ts; a wrong shape ends as the generic message.
  return loadInventoryResults(query, {
    getUserId: sessionDeps(supabase).getUserId,
    // Program team only (AC8): the page shows answers, so it also needs responses:read, which
    // Direktörlük does not have. Each refusal is logged by requirePermission.
    canReadResults: async () =>
      (await requirePermission("participant_results", "read", { supabase: await supabase() })).ok &&
      (await requirePermission("responses", "read", { supabase: await supabase() })).ok,

    // The database pairs inventories by iteration, squad and sprint; a period without them has no section score.
    async listInventoryPeriods() {
      return check(
        await (await deg360())
          .from("periods")
          .select("id, source, status, iteration_id, team_id, sprint_id, starts_at")
          .in("source", Object.values(INVENTORY_SOURCES))
          .not("iteration_id", "is", null)
          .not("team_id", "is", null),
      );
    },

    async listIterations(ids) {
      return ids.length === 0 ? [] : check(await (await ortak()).from("iterations").select("id, name").in("id", ids));
    },

    async listSquads(ids) {
      return ids.length === 0 ? [] : check(await (await ortak()).from("squads").select("id, name").in("id", ids));
    },

    async listSprints(ids) {
      return ids.length === 0 ? [] : check(await (await ortak()).from("sprints").select("id, name").in("id", ids));
    },

    async listAssignments(periodId) {
      return check(
        await (await deg360())
          .from("assignments")
          .select("ratee_id, status, completed_at")
          .eq("period_id", periodId)
          .eq("rater_type", "self")
          .is("removed_at", null),
      );
    },

    async listUsers(ids) {
      const rows: unknown[] = [];
      for (let start = 0; start < ids.length; start += IDS_PER_REQUEST) {
        const chunk = check(
          await (await ortak())
            .from("users")
            .select("id, name, surname")
            .in("id", ids.slice(start, start + IDS_PER_REQUEST)),
        );
        rows.push(...(chunk ?? []));
      }
      return rows;
    },

    // Only questions copied from the question set; is_scored comes from the set.
    async listQuestions(periodId) {
      const rows = check(
        await (await deg360())
          .from("period_questions")
          .select(
            "id, inventory_question_id, body, position, section, question_type, allow_multiple, " +
              "set_question:inventory_set_questions!period_questions_inventory_question_id_fkey(is_scored), " +
              "options:question_options!question_options_period_question_id_fkey(label, score)",
          )
          .eq("period_id", periodId)
          .not("inventory_question_id", "is", null),
      );
      return (rows ?? []).map((row) => {
        const { set_question: setQuestion, ...rest } = row as unknown as Record<string, unknown> & {
          set_question: { is_scored: boolean } | null;
        };
        return { ...rest, is_scored: setQuestion?.is_scored ?? false };
      });
    },

    async listSectionScores(participantId) {
      return check(
        await (await deg360()).rpc("get_inventory_section_progress", { p_participant_id: participantId }),
      );
    },

    // The participant's own answers only: the inventory is a self assessment.
    async listQuestionScores(periodId, participantId) {
      return check(
        await (await deg360())
          .rpc("get_period_scores", { p_period_id: periodId })
          .eq("participant_id", participantId)
          .eq("rater_type", "self")
          .select("period_question_id, score"),
      );
    },

    async listAnswerChanges(participantId) {
      return check(
        await (await deg360()).rpc("get_inventory_answer_changes", { p_participant_id: participantId }),
      );
    },

    // "Son 360 puanı": the participant's overall score (evaluation_type null) of published sprint periods.
    async listLatestOverallScores(participantId) {
      return check(
        await (await deg360())
          .from("participant_type_scores")
          .select("score, period:periods!participant_type_scores_period_id_fkey!inner(title, published_at)")
          .eq("participant_id", participantId)
          .is("evaluation_type", null)
          .eq("period.source", "system")
          .eq("period.result_status", "published"),
      );
    },

    logError: logTo("getInventoryResultsPage"),
  });
}
