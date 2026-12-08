// Connects the framework picker (framework.ts) to Supabase.
// Kept thin: the rules live in framework.ts. Uses the server client with the
// user's session, so RLS applies (no admin client, AGENTS.md section 6).
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import { BANK_QUESTION_TYPES } from "@/features/question-bank/schemas";
import type { BankQuestionRow } from "@/features/question-bank/question-bank";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission, type ServerClient } from "@/lib/auth/guard";

import {
  loadFrameworkPicker,
  type CompetencyType,
  type FrameworkCompetencyRow,
  type FrameworkPicker,
} from "./framework";

/**
 * The framework is stored in the question bank, so reading it needs the same
 * permission as the bank picker. Assumed name (karar bekliyor), as in question-bank/data.ts.
 */
const BANK_RESOURCE = "question_bank";

/** The framework picker on the period questions page. The caller sits in <Suspense>. */
export async function getFrameworkPicker(periodId: string): Promise<ActionResult<FrameworkPicker>> {
  // Per-request data (session + database): wait for a real request under cacheComponents.
  await connection();

  // The permission check runs first and keeps the client it created, so
  // every later query uses the same session.
  let client: ServerClient | undefined;
  const deg360 = () => {
    if (!client) throw new Error("Framework query before the permission check");
    return client.schema("deg360");
  };

  return loadFrameworkPicker(periodId, {
    async authorize() {
      const auth = await requirePermission(BANK_RESOURCE, "read");
      if (!auth.ok) return { ok: false, message: auth.message };
      client = auth.supabase;
      return { ok: true, userId: auth.user.id };
    },

    async listFrameworkQuestions() {
      const { data, error } = await deg360()
        .from("question_bank")
        .select("id, body, competency_id, question_type, rater_types, options, archived_at")
        .eq("is_framework", true)
        .is("archived_at", null)
        .order("created_at", { ascending: true });
      if (error) throw new Error(`Could not read framework questions: ${error.message}`);
      return z.array(bankRowSchema).parse(data);
    },

    async listCompetencies() {
      const { data, error } = await deg360().from("competencies").select("id, name, type, is_active");
      if (error) throw new Error(`Could not read competencies: ${error.message}`);
      return z.array(competencyRowSchema).parse(data);
    },

    async listLinkedBankQuestionIds(id) {
      const { data, error } = await deg360()
        .from("period_questions")
        .select("bank_question_id")
        .eq("period_id", id)
        .not("bank_question_id", "is", null);
      if (error) throw new Error(`Could not read period questions: ${error.message}`);
      return z
        .array(z.object({ bank_question_id: z.string() }))
        .parse(data)
        .map((row) => row.bank_question_id);
    },

    // Server log only (Vercel logs). Never sent to the browser.
    logError: (error) => console.error("[getFrameworkPicker]", error),
  });
}

// The server client is not typed with src/types/database.ts, so each row's
// shape is checked here. A wrong shape throws and ends as the generic message.

const competencyRowSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    type: z.enum(["common", "domain_specific"] satisfies CompetencyType[]),
    is_active: z.boolean(),
  })
  .transform(
    (row): FrameworkCompetencyRow => ({ id: row.id, name: row.name, type: row.type, isActive: row.is_active }),
  );

const bankRowSchema = z
  .object({
    id: z.string(),
    body: z.string(),
    competency_id: z.string(),
    question_type: z.enum(BANK_QUESTION_TYPES),
    rater_types: z.array(z.string()),
    options: z.unknown(),
    archived_at: z.string().nullable(),
  })
  .transform(
    (row): BankQuestionRow => ({
      id: row.id,
      body: row.body,
      competencyId: row.competency_id,
      questionType: row.question_type,
      raterTypes: row.rater_types,
      options: row.options,
      archivedAt: row.archived_at,
    }),
  );
