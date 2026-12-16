// Reads the baseline inventory results page from Supabase (US 2.1.2, T2.1.2-1).
// Kept thin: the rules live in inventory-results.ts. Uses the server client
// with the user's session, so RLS applies (no admin client, AGENTS.md section 6).
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { RATER_TYPES } from "@/lib/rater-types";
import { check, lazyClient, logTo, sessionDeps } from "@/features/results/supabase-deps";

import {
  loadInventoryResults,
  type CompetencyType,
  type InventoryResultsPage,
} from "./inventory-results";

/** Ids per request: a long id list in the URL is refused by the server. */
const IDS_PER_REQUEST = 100;

export async function getInventoryResultsPage(
  participantId: string | null,
): Promise<ActionResult<InventoryResultsPage>> {
  // Per-request data (session + database): wait for a real request under cacheComponents.
  await connection();

  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return loadInventoryResults(participantId, {
    getUserId: session.getUserId,
    canReadResults: async () =>
      (await requirePermission("participant_results", "read", { supabase: await supabase() })).ok,

    // Same rule as the import (US 2.1.1): the latest period with this source.
    async getInventoryPeriod() {
      const row = check(
        await (await deg360())
          .from("periods")
          .select("id, title")
          .eq("source", "baseline_inventory")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      );
      return row === null ? null : periodSchema.parse(row);
    },

    async listInventoryAssignments(periodId) {
      const rows = check(
        await (await deg360())
          .from("assignments")
          .select("ratee_id, status, completed_at")
          .eq("period_id", periodId)
          .eq("rater_type", "self")
          .is("removed_at", null),
      );
      return z.array(assignmentSchema).parse(rows);
    },

    async listParticipants(ids) {
      const ortak = (await supabase()).schema("ortak");
      const rows: z.infer<typeof userSchema>[] = [];
      for (let start = 0; start < ids.length; start += IDS_PER_REQUEST) {
        const chunk = check(
          await ortak
            .from("users")
            .select("id, name, surname")
            .in("id", ids.slice(start, start + IDS_PER_REQUEST)),
        );
        rows.push(...z.array(userSchema).parse(chunk));
      }
      return rows;
    },

    async listQuestions(periodId) {
      const rows = check(
        await (await deg360())
          .from("period_questions")
          .select(
            "id, body, position, competency_id, section, question_type, weight, question_options!question_options_period_question_id_fkey(score)",
          )
          .eq("period_id", periodId),
      );
      return z.array(questionSchema).parse(rows);
    },

    async listCompetencies() {
      const rows = check(await (await deg360()).from("competencies").select("id, name, type"));
      return z.array(competencySchema).parse(rows);
    },

    async listScores(periodId) {
      const rows = check(await (await deg360()).rpc("get_period_scores", { p_period_id: periodId }));
      return z.array(scoreSchema).parse(rows ?? []);
    },

    async listComments(periodId) {
      const rows = check(await (await deg360()).rpc("get_period_comments", { p_period_id: periodId }));
      return z.array(commentSchema).parse(rows ?? []);
    },

    logError: logTo("getInventoryResultsPage"),
  });
}

// The server client is not typed with src/types/database.ts, so each row's
// shape is checked here. A wrong shape throws and ends as the generic message.

const periodSchema = z.object({ id: z.string(), title: z.string().nullable() });

const assignmentSchema = z.object({
  ratee_id: z.string(),
  status: z.string(),
  completed_at: z.string().nullable(),
});

const userSchema = z.object({ id: z.string(), name: z.string(), surname: z.string() });

const questionSchema = z.object({
  id: z.string(),
  body: z.string(),
  position: z.number(),
  competency_id: z.string().nullable(),
  section: z.string().nullable(),
  question_type: z.string(),
  weight: z.coerce.number(),
  question_options: z.array(z.object({ score: z.coerce.number().nullable() })),
});

const competencySchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["common", "domain_specific"] satisfies CompetencyType[]),
});

const scoreSchema = z.object({
  participant_id: z.string(),
  rater_type: z.enum(RATER_TYPES),
  rater_key: z.string(),
  competency_id: z.string().nullable(),
  period_question_id: z.string(),
  score: z.coerce.number(),
  rater_id: z.string().nullable().optional(),
});

const commentSchema = z.object({
  participant_id: z.string(),
  competency_id: z.string().nullable(),
  rater_type: z.string(),
  texts: z.array(z.string()),
});
