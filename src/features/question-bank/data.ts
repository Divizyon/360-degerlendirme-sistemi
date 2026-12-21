// Connects the question bank rules (question-bank.ts) to Supabase.
// Kept thin: every rule lives in question-bank.ts. Uses the server client with
// the user's session, so RLS applies (no admin client, AGENTS.md section 6).
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { STORED_COMMENT_KINDS } from "@/lib/comment-kinds";
import { requirePermission, type ServerClient } from "@/lib/auth/guard";

import {
  loadBankPicker,
  type AddToPeriodDeps,
  type BankPicker,
  type PeriodStatus,
} from "./add-to-period";
import {
  loadBankQuestionForEdit,
  loadNewBankQuestion,
  loadQuestionBank,
  type Authorize,
  type BankQuestionInsert,
  type CreateBankQuestionDeps,
  type DeleteBankQuestionDeps,
  type NewBankQuestion,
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
import { BANK_QUESTION_TYPES, type BankFilter, type BankQuestionType } from "./schemas";
import { countUsagePerQuestion, type QuestionBankStats } from "./summary";

/**
 * Permission resource for the bank in ortak.role_permissions.
 * Assumed name (karar bekliyor): to be confirmed in divizyon-veri.
 */
const BANK_RESOURCE = "question_bank";

type Action = "read" | "create" | "update" | "delete";

/** Adding to a period writes period_questions, so it needs that permission (as US 1.2.1). */
const PERIOD_QUESTIONS_RESOURCE = "period_questions";

/** Reads the bank list for the page. The caller sits in <Suspense>. */
export async function getQuestionBank(filter: BankFilter): Promise<ActionResult<QuestionBankPage>> {
  // Per-request data (session + database): wait for a real request under cacheComponents.
  await connection();
  return loadQuestionBank(filter, createListDeps());
}

/**
 * Reads active/archived totals and per-question period usage counts (read-only, existing RLS).
 * Returns null if permission check or query fails so the list still renders.
 */
export async function getQuestionBankStats(): Promise<QuestionBankStats | null> {
  await connection();
  const { authorize, deg360 } = createSession("read");
  const auth = await authorize();
  if (!auth.ok) return null;

  try {
    const [bankRes, linksRes] = await Promise.all([
      deg360().from("question_bank").select("archived_at"),
      deg360()
        .from("period_questions")
        .select("bank_question_id, period_id")
        .not("bank_question_id", "is", null),
    ]);

    let activeCount = 0;
    let archivedCount = 0;
    if (!bankRes.error && bankRes.data) {
      for (const row of bankRes.data) {
        if (row.archived_at === null) activeCount += 1;
        else archivedCount += 1;
      }
    }

    const usageByQuestionId =
      !linksRes.error && linksRes.data
        ? countUsagePerQuestion(
            linksRes.data
              .filter((r): r is { bank_question_id: string; period_id: string } => r.bank_question_id !== null)
              .map((r) => ({ bankQuestionId: r.bank_question_id, periodId: r.period_id })),
          )
        : null;

    return { activeCount, archivedCount, usageByQuestionId };
  } catch (error) {
    console.error("[getQuestionBankStats]", error);
    return null;
  }
}

/** Reads one bank question for the edit page. The caller sits in <Suspense>. */
export async function getBankQuestionForEdit(id: string): Promise<ActionResult<BankQuestionEdit>> {
  await connection();
  return loadBankQuestionForEdit(id, createEditDeps("[getBankQuestionForEdit]"));
}

/** The bank picker on the period questions page (T1.2.4-02). The caller sits in <Suspense>. */
export async function getBankPicker(periodId: string): Promise<ActionResult<BankPicker>> {
  await connection();
  const { authorize, deg360 } = createSession("read");

  return loadBankPicker(periodId, {
    authorize,
    listCompetencies: () => listCompetencies(deg360()),

    async listActiveBankQuestions() {
      const { data, error } = await deg360()
        .from("question_bank")
        .select(BANK_COLUMNS)
        .is("archived_at", null)
        .order("created_at", { ascending: false });
      if (error) throw new Error(`Could not read question bank: ${error.message}`);
      return z.array(bankRowSchema).parse(data);
    },

    listLinkedBankQuestionIds: (id) => listLinkedBankQuestionIds(deg360(), id),

    logError: (error) => console.error("[getBankPicker]", error),
  });
}

/**
 * The permission check runs first and keeps the client it created, so every
 * later query uses the same session. A query before the check is a bug.
 */
function createSession(action: Action, resource: string = BANK_RESOURCE) {
  let client: ServerClient | undefined;

  const authorize: Authorize = async () => {
    const auth = await requirePermission(resource, action);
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

async function listLinkedBankQuestionIds(deg360: Deg360, periodId: string): Promise<string[]> {
  const { data, error } = await deg360
    .from("period_questions")
    .select("bank_question_id")
    .eq("period_id", periodId)
    .not("bank_question_id", "is", null);
  if (error) throw new Error(`Could not read period questions: ${error.message}`);
  return z
    .array(z.object({ bank_question_id: z.string() }))
    .parse(data)
    .map((row) => row.bank_question_id);
}

/** Bank questions with the same competency and type (archived too), to find a duplicate. */
async function listSimilarBankQuestions(
  deg360: Deg360,
  competencyId: string,
  questionType: BankQuestionType,
): Promise<{ body: string; archivedAt: string | null }[]> {
  const { data, error } = await deg360
    .from("question_bank")
    .select("body, archived_at")
    .eq("competency_id", competencyId)
    .eq("question_type", questionType);
  if (error) throw new Error(`Could not read question bank: ${error.message}`);
  return z
    .array(z.object({ body: z.string(), archived_at: z.string().nullable() }))
    .parse(data)
    .map((row) => ({ body: row.body, archivedAt: row.archived_at }));
}

async function insertBankQuestion(deg360: Deg360, values: BankQuestionInsert): Promise<void> {
  const { error } = await deg360.from("question_bank").insert(values);
  if (error) throw new Error(`Could not save bank question: ${error.message}`);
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
        // question_options'tan period_questions'a iki FK var (period_question_id,
        // next_question_id); hangisi olduğu yazılmazsa Supabase PGRST201 verir.
        .select(
          "body, competency_id, question_type, rater_types, question_options!question_options_period_question_id_fkey(label, score, position)",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(`Could not read period question: ${error.message}`);
      return data === null ? null : periodQuestionSchema.parse(data);
    },

    listSimilarBankQuestions: (competencyId, questionType) =>
      listSimilarBankQuestions(deg360(), competencyId, questionType),
    insertBankQuestion: (values) => insertBankQuestion(deg360(), values),

    newId: () => crypto.randomUUID(),

    logError: (error) => console.error("[saveQuestionToBankAction]", error),
  };
}

/** Deps for the new question page and its Server Action ("+ Yeni soru"). */
export function createNewBankQuestionDeps(logLabel: string): CreateBankQuestionDeps {
  const { authorize, deg360 } = createSession("create");

  return {
    authorize,
    listCompetencies: () => listCompetencies(deg360()),
    listSimilarBankQuestions: (competencyId, questionType) =>
      listSimilarBankQuestions(deg360(), competencyId, questionType),
    insertBankQuestion: (values) => insertBankQuestion(deg360(), values),
    newId: () => crypto.randomUUID(),
    // Server log only (ADR-0013). Never sent to the browser.
    logError: (error) => console.error(logLabel, error),
  };
}

/** Reads the active competencies for the new question page. The caller sits in <Suspense>. */
export async function getNewBankQuestion(): Promise<ActionResult<NewBankQuestion>> {
  await connection();
  return loadNewBankQuestion(createNewBankQuestionDeps("[getNewBankQuestion]"));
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

/** Deps for "Sil" on a bank question. */
export function createDeleteDeps(): DeleteBankQuestionDeps {
  const { authorize, deg360 } = createSession("delete");

  return {
    authorize,

    async deleteQuestion(id) {
      // .select() returns the deleted rows: none means the row is gone or RLS hid it.
      const { data, error } = await deg360().from("question_bank").delete().eq("id", id).select("id");
      if (error) throw new Error(`Could not delete bank question: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },

    logError: (error) => console.error("[deleteBankQuestionAction]", error),
  };
}

/** Deps for "Seçilenleri döneme ekle" (T1.2.4-02). */
export function createAddToPeriodDeps(): AddToPeriodDeps {
  const { authorize, deg360 } = createSession("create", PERIOD_QUESTIONS_RESOURCE);

  return {
    authorize,

    async getPeriodStatus(periodId) {
      const { data, error } = await deg360().from("periods").select("status").eq("id", periodId).maybeSingle();
      if (error) throw new Error(`Could not read period: ${error.message}`);
      return data === null ? null : periodStatusSchema.parse(data).status;
    },

    async getBankQuestions(ids) {
      const { data, error } = await deg360().from("question_bank").select(BANK_COLUMNS).in("id", ids);
      if (error) throw new Error(`Could not read question bank: ${error.message}`);
      return z.array(bankRowSchema).parse(data);
    },

    async listActiveCompetencyIds() {
      return (await listCompetencies(deg360()))
        .filter((competency) => competency.isActive)
        .map((competency) => competency.id);
    },

    listLinkedBankQuestionIds: (periodId) => listLinkedBankQuestionIds(deg360(), periodId),

    async getMaxPosition(periodId) {
      const { data, error } = await deg360()
        .from("period_questions")
        .select("position")
        .eq("period_id", periodId)
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`Could not read period questions: ${error.message}`);
      return data === null ? null : z.object({ position: z.number() }).parse(data).position;
    },

    async insertQuestions(rows) {
      const { error } = await deg360().from("period_questions").insert(rows);
      // The code (e.g. "23505") must survive: the rule retries on a position clash.
      if (error) throw Object.assign(new Error(`Could not copy questions: ${error.message}`), { code: error.code });
    },

    async insertOptions(rows) {
      const { error } = await deg360().from("question_options").insert(rows);
      if (error) throw new Error(`Could not copy options: ${error.message}`);
    },

    async deleteQuestions(ids) {
      const { error } = await deg360().from("period_questions").delete().in("id", ids);
      if (error) throw new Error(`Could not undo copied questions: ${error.message}`);
    },

    newId: () => crypto.randomUUID(),

    logError: (error) => console.error("[addBankQuestionsToPeriodAction]", error),
  };
}

// The server client is not typed with src/types/database.ts, so each row's
// shape is checked here. A wrong shape throws and ends as the generic message.

const BANK_COLUMNS = "id, body, competency_id, question_type, rater_types, options, archived_at, comment_kind";

const periodStatusSchema = z.object({
  status: z.enum(["draft", "active", "closed"] satisfies PeriodStatus[]),
});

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
    // UI 13 (divizyon-veri 20261219100000): not in the generated types yet; missing reads as null.
    comment_kind: z.enum(STORED_COMMENT_KINDS).nullable().optional(),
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
      commentKind: row.comment_kind ?? null,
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
