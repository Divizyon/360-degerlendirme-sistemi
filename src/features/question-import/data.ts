// US 1.2.6 – database reads for the question upload. Server only.
// Every query uses the signed-in person's client, so RLS applies (ADR-0005).
import "server-only";

import { z } from "zod";

import type { ServerClient } from "@/lib/auth/guard";

import type { ExistingQuestion } from "./duplicates";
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
