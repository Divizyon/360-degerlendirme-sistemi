// US 1.2.6 – database reads for the question upload. Server only.
// Every query uses the signed-in person's client, so RLS applies (ADR-0005).
import "server-only";

import { z } from "zod";

import type { ServerClient } from "@/lib/auth/guard";

import type { ExistingQuestion } from "./duplicates";
import type {
  BankQuestionInsert,
  ExistingBankQuestion,
  ImportRowInsert,
  PeriodQuestionInsert,
  QuestionOptionInsert,
} from "./records";
import type { ImportInsert, PeriodQuestionRef } from "./save";
import { IMPORT_BUCKET } from "./upload";
import { periodOptionRowSchema, type PeriodOption, toPeriodOption } from "./period-option";
import type { CompetencyRef } from "./schemas";

function failed(what: string, error: { message: string }): Error {
  return new Error(`Could not read ${what}: ${error.message}`);
}

const competencyRowsSchema = z.array(z.object({ id: z.string(), name: z.string() }));
const questionRowsSchema = z.array(z.object({ body: z.string(), competency_id: z.string() }));

/** Questions are added only to periods that have not started yet. */
export async function listDraftPeriods(supabase: ServerClient): Promise<PeriodOption[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("periods")
    .select("id, title, starts_at, ends_at")
    .eq("status", "draft")
    .order("starts_at", { ascending: false });
  if (error) throw failed("periods", error);
  return z.array(periodOptionRowSchema).parse(data).map(toPeriodOption);
}

export async function isDraftPeriod(supabase: ServerClient, periodId: string): Promise<boolean> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("periods")
    .select("id")
    .eq("id", periodId)
    .eq("status", "draft")
    .maybeSingle();
  if (error) throw failed("period", error);
  return data !== null;
}

export async function listActiveCompetencies(supabase: ServerClient): Promise<CompetencyRef[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("competencies")
    .select("id, name")
    .eq("is_active", true)
    .order("name");
  if (error) throw failed("competencies", error);
  return competencyRowsSchema.parse(data);
}

/**
 * Questions a new row must not repeat (US 1.2.6 AC5): the period's
 * questions, or the question bank when there is no period.
 */
export async function listExistingQuestions(
  supabase: ServerClient,
  periodId: string | null,
): Promise<ExistingQuestion[]> {
  const result =
    periodId === null
      ? await supabase.schema("deg360").from("question_bank").select("body, competency_id")
      : await supabase
          .schema("deg360")
          .from("period_questions")
          .select("body, competency_id")
          .eq("period_id", periodId);
  if (result.error) throw failed("questions", result.error);
  return questionRowsSchema
    .parse(result.data)
    .map((question) => ({ body: question.body, competencyId: question.competency_id }));
}

// ---- Saving (US 1.2.6 AC4). Used by saveQuestionImportAction. ----

/** Keeps Postgres' `code` ("23505") and message (index name) for save.ts. */
class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

function throwIfError(result: { error: { message: string; code?: string } | null }): void {
  if (result.error) throw new DatabaseError(result.error);
}

export async function canWriteBank(supabase: ServerClient): Promise<boolean> {
  const { data, error } = await supabase.schema("ortak").rpc("has_permission", {
    p_app: "degerlendirme",
    p_resource: "question_bank",
    p_action: "create",
  });
  if (error) throw new DatabaseError(error);
  return data === true;
}

/** The uploaded file, or null when it is not there (or the user may not read it). */
export async function downloadImportFile(
  supabase: ServerClient,
  path: string,
): Promise<ArrayBuffer | null> {
  const { data, error } = await supabase.storage.from(IMPORT_BUCKET).download(path);
  if (error) {
    console.error("[downloadImportFile]", error);
    return null;
  }
  return data.arrayBuffer();
}

export async function listPeriodQuestionRefs(
  supabase: ServerClient,
  periodId: string,
): Promise<PeriodQuestionRef[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("period_questions")
    .select("body, competency_id, position")
    .eq("period_id", periodId);
  if (error) throw new DatabaseError(error);
  return data.map((row) => ({ body: row.body, competencyId: row.competency_id, position: row.position }));
}

export async function listBankQuestionRefs(supabase: ServerClient): Promise<ExistingBankQuestion[]> {
  const { data, error } = await supabase.schema("deg360").from("question_bank").select("id, body, competency_id");
  if (error) throw new DatabaseError(error);
  return data.map((row) => ({ id: row.id, body: row.body, competencyId: row.competency_id }));
}

// No .select() after an insert: some roles may insert but not read (e.g. imports).
export async function insertImport(supabase: ServerClient, row: ImportInsert): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("imports").insert(row));
}

export async function insertBankQuestions(supabase: ServerClient, rows: BankQuestionInsert[]): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("question_bank").insert(rows));
}

export async function insertPeriodQuestions(supabase: ServerClient, rows: PeriodQuestionInsert[]): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("period_questions").insert(rows));
}

export async function insertQuestionOptions(supabase: ServerClient, rows: QuestionOptionInsert[]): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("question_options").insert(rows));
}

export async function insertImportRows(supabase: ServerClient, rows: ImportRowInsert[]): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("import_rows").insert(rows));
}

export async function setImportStatus(
  supabase: ServerClient,
  importId: string,
  status: "done" | "failed",
): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("imports").update({ status }).eq("id", importId));
}
