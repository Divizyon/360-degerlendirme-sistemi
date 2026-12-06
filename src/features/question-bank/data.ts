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
  type LoadQuestionBankDeps,
  type PeriodQuestionSource,
  type QuestionBankPage,
  type SaveToBankDeps,
  type SetArchivedDeps,
  type UpdateBankQuestionDeps,
} from "./question-bank";
import { BANK_QUESTION_TYPES, type BankFilter } from "./schemas";

/**
 * Permission resource for the bank in ortak.role_permissions.
 * Assumed name (karar bekliyor): to be confirmed in divizyon-veri.
 */
const BANK_RESOURCE = "question_bank";

type Action = "read" | "create" | "update";

/** Reads the bank list for the page. The caller sits in <Suspense>. */
export async function getQuestionBank(filter: BankFilter): Promise<ActionResult<QuestionBankPage>> {
  // Per-request data (session + database): wait for a real request under cacheComponents.
  await connection();
  return loadQuestionBank(filter, createListDeps());
}

/** Reads one bank question for the edit page. The caller sits in <Suspense>. */
export async function getBankQuestionForEdit(id: string): Promise<ActionResult<BankQuestionEdit>> {
  await connection();
  return loadBankQuestionForEdit(id, createEditDeps("[getBankQuestionForEdit]"));
}

/**
 * The permission check runs first and keeps the client it created, so every
 * later query uses the same session. A query before the check is a bug.
 */
function createSession(action: Action) {
  let client: ServerClient | undefined;

  const authorize: Authorize = async () => {
    const auth = await requirePermission(BANK_RESOURCE, action);
    if (!auth.ok) return { ok: false, message: auth.message };
    client = auth.supabase;
    return { ok: true, userId: auth.user.id };
  };

  const deg360 = () => {
    if (!client) throw new Error("Question bank query before the permission check");
    return client.schema("deg360");
  };

  return { authorize, deg360 };
}

type Deg360 = ReturnType<ReturnType<typeof createSession>["deg360"]>;

async function listCompetencies(deg360: Deg360): Promise<BankCompetency[]> {
  const { data, error } = await deg360.from("competencies").select("id, name, is_active");
  if (error) throw new Error(`Could not read competencies: ${error.message}`);
  return competencyRowsSchema.parse(data);
}

function createListDeps(): LoadQuestionBankDeps {
  const { authorize, deg360 } = createSession("read");

  return {
    authorize,
    listCompetencies: () => listCompetencies(deg360()),

    async listBankQuestions(filter) {
      let query = deg360()
        .from("question_bank")
        .select(BANK_COLUMNS)
        .order("created_at", { ascending: false });
      if (filter.competencyId) query = query.eq("competency_id", filter.competencyId);
      if (filter.questionType) query = query.eq("question_type", filter.questionType);
      // rater_types is an array: keep questions whose list holds the relation.
      if (filter.relation) query = query.contains("rater_types", [filter.relation]);
      // AC4: archived questions are listed only in the archive view.
      query =
        filter.status === "archived"
          ? query.not("archived_at", "is", null)
          : query.is("archived_at", null);

      const { data, error } = await query;
      if (error) throw new Error(`Could not read question bank: ${error.message}`);
      return z.array(bankRowSchema).parse(data);
    },

    logError: (error) => console.error("[getQuestionBank]", error),
  };
}

/** Deps for the edit page and the edit Server Action. */
export function createEditDeps(logLabel: string): UpdateBankQuestionDeps {
  const { authorize, deg360 } = createSession("update");

  return {
    authorize,
    listCompetencies: () => listCompetencies(deg360()),

    async getBankQuestion(id) {
      const { data, error } = await deg360()
        .from("question_bank")
        .select(BANK_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(`Could not read bank question: ${error.message}`);
      return data === null ? null : bankRowSchema.parse(data);
    },

    async updateBankQuestion(id, values) {
      // .select() returns the changed rows: none means the row is gone or
      // RLS hid it, and the user sees "not found" instead of a false success.
      const { data, error } = await deg360()
        .from("question_bank")
        .update(values)
        .eq("id", id)
        .select("id");
      if (error) throw new Error(`Could not update bank question: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },

    // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
    logError: (error) => console.error(logLabel, error),
  };
}

/** Deps for the "Havuza kaydet" Server Action (AC1). */
export function createSaveToBankDeps(): SaveToBankDeps {
  const { authorize, deg360 } = createSession("create");

  return {
    authorize,

    async getPeriodQuestion(id) {
      const { data, error } = await deg360()
        .from("period_questions")
        .select("body, competency_id, question_type, rater_types, question_options(label, score, position)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(`Could not read period question: ${error.message}`);
      return data === null ? null : periodQuestionSchema.parse(data);
    },

    async listSimilarBankQuestions(competencyId, questionType) {
      const { data, error } = await deg360()
        .from("question_bank")
        .select("body, archived_at")
        .eq("competency_id", competencyId)
        .eq("question_type", questionType);
      if (error) throw new Error(`Could not read question bank: ${error.message}`);
      return z
        .array(z.object({ body: z.string(), archived_at: z.string().nullable() }))
        .parse(data)
        .map((row) => ({ body: row.body, archivedAt: row.archived_at }));
    },

    async insertBankQuestion(values) {
      const { error } = await deg360().from("question_bank").insert(values);
      if (error) throw new Error(`Could not save bank question: ${error.message}`);
    },

    newId: () => crypto.randomUUID(),

    logError: (error) => console.error("[saveQuestionToBankAction]", error),
  };
}

/** Deps for the archive / unarchive Server Action (AC4). */
export function createSetArchivedDeps(): SetArchivedDeps {
  const { authorize, deg360 } = createSession("update");

  return {
    authorize,

    async setArchivedAt(id, archivedAt) {
      // .select() returns the changed rows: none means the row is gone or RLS hid it.
      const { data, error } = await deg360()
        .from("question_bank")
        .update({ archived_at: archivedAt })
        .eq("id", id)
        .select("id");
      if (error) throw new Error(`Could not change archive state: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },

    now: () => new Date().toISOString(),

    logError: (error) => console.error("[setBankQuestionArchivedAction]", error),
  };
}

// The server client is not typed with src/types/database.ts, so each row's
// shape is checked here. A wrong shape throws and ends as the generic message.

const BANK_COLUMNS = "id, body, competency_id, question_type, rater_types, options, archived_at";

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

const periodQuestionSchema = z
  .object({
    body: z.string(),
    competency_id: z.string(),
    question_type: z.enum(BANK_QUESTION_TYPES),
    rater_types: z.array(z.string()),
    question_options: z.array(
      z.object({ label: z.string(), score: z.number().nullable(), position: z.number() }),
    ),
  })
  .transform(
    (row): PeriodQuestionSource => ({
      body: row.body,
      competencyId: row.competency_id,
      questionType: row.question_type,
      raterTypes: row.rater_types,
      options: row.question_options
        .toSorted((a, b) => a.position - b.position)
        .map((option) => ({ label: option.label, score: option.score })),
    }),
  );
