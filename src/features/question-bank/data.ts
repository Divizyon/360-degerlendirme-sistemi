// Connects the question bank rules (question-bank.ts) to Supabase.
// Kept thin: every rule lives in question-bank.ts. Uses the server client with
// the user's session, so RLS applies (no admin client, AGENTS.md section 6).
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission, type ServerClient } from "@/lib/auth/guard";

import {
  loadBankQuestionForEdit,
  loadQuestionBank,
  type Authorize,
  type BankCompetency,
  type BankQuestionEdit,
  type BankQuestionRow,
  type BankQuestionUpdate,
  type QuestionBankPage,
  type UpdateBankQuestionDeps,
} from "./question-bank";
import { BANK_QUESTION_TYPES, type BankFilter } from "./schemas";

/**
 * Permission resource for the bank in ortak.role_permissions.
 * Assumed name (karar bekliyor): to be confirmed in divizyon-veri.
 */
const BANK_RESOURCE = "question_bank";

type Action = "read" | "update";

/** Reads the bank list for the page. The caller sits in <Suspense>. */
export async function getQuestionBank(filter: BankFilter): Promise<ActionResult<QuestionBankPage>> {
  // Per-request data (session + database): wait for a real request under cacheComponents.
  await connection();
  return loadQuestionBank(filter, createDeps("read", "[getQuestionBank]"));
}

/** Reads one bank question for the edit page. The caller sits in <Suspense>. */
export async function getBankQuestionForEdit(id: string): Promise<ActionResult<BankQuestionEdit>> {
  await connection();
  return loadBankQuestionForEdit(id, createDeps("update", "[getBankQuestionForEdit]"));
}

/**
 * Database access for the rules. The permission check runs first and keeps
 * the client it created, so every later query uses the same session.
 */
export function createDeps(action: Action, logLabel: string): UpdateBankQuestionDeps & {
  listBankQuestions(filter: BankFilter): Promise<BankQuestionRow[]>;
} {
  let client: ServerClient | undefined;
  const supabase = () => {
    if (!client) throw new Error("Question bank query before the permission check");
    return client;
  };

  const authorize: Authorize = async () => {
    const auth = await requirePermission(BANK_RESOURCE, action);
    if (!auth.ok) return { ok: false, message: auth.message };
    client = auth.supabase;
    return { ok: true };
  };

  return {
    authorize,

    async listCompetencies() {
      const { data, error } = await supabase()
        .schema("deg360")
        .from("competencies")
        .select("id, name, is_active");
      if (error) throw new Error(`Could not read competencies: ${error.message}`);
      return competencyRowsSchema.parse(data);
    },

    async listBankQuestions(filter) {
      let query = supabase()
        .schema("deg360")
        .from("question_bank")
        .select(BANK_COLUMNS)
        .order("created_at", { ascending: false });
      if (filter.competencyId) query = query.eq("competency_id", filter.competencyId);
      if (filter.questionType) query = query.eq("question_type", filter.questionType);

      const { data, error } = await query;
      if (error) throw new Error(`Could not read question bank: ${error.message}`);
      return bankRowsSchema.parse(data);
    },

    async getBankQuestion(id) {
      const { data, error } = await supabase()
        .schema("deg360")
        .from("question_bank")
        .select(BANK_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(`Could not read bank question: ${error.message}`);
      return data === null ? null : bankRowSchema.parse(data);
    },

    async updateBankQuestion(id: string, values: BankQuestionUpdate) {
      // .select() returns the changed rows: none means the row is gone or
      // RLS hid it, and the user sees "not found" instead of a false success.
      const { data, error } = await supabase()
        .schema("deg360")
        .from("question_bank")
        .update(values)
        .eq("id", id)
        .select("id");
      if (error) throw new Error(`Could not update bank question: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error(logLabel, error);
    },
  };
}

// The server client is not typed with src/types/database.ts, so each row's
// shape is checked here. A wrong shape throws and ends as the generic message.

const BANK_COLUMNS = "id, body, competency_id, question_type, options";

const competencyRowsSchema = z.array(
  z
    .object({ id: z.string(), name: z.string(), is_active: z.boolean() })
    .transform((row): BankCompetency => ({ id: row.id, name: row.name, isActive: row.is_active })),
);

const bankRowSchema = z
  .object({
    id: z.string(),
    body: z.string(),
    competency_id: z.string(),
    question_type: z.enum(BANK_QUESTION_TYPES),
    options: z.unknown(),
  })
  .transform(
    (row): BankQuestionRow => ({
      id: row.id,
      body: row.body,
      competencyId: row.competency_id,
      questionType: row.question_type,
      options: row.options,
    }),
  );

const bankRowsSchema = z.array(bankRowSchema);
