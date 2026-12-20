// Server-only: adds "(3/8 soru)" progress to the signed-in rater's tasks in
// progress (T: [Tasarım Uyum 10] AC3). Kept out of get-assigned-evaluations.ts
// so that file only needs one line to use it.
import "server-only";

import {
  toFormResponseRow,
  type FormOptionRow,
  type FormQuestionRow,
  type MyResponseRow,
} from "@/features/period/evaluation-form-data";
import type { createClient } from "@/lib/supabase/server";

import type { RawAssignmentRow } from "./assigned-evaluations";
import { computeAssignmentProgress } from "./assignment-progress";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type PeriodQuestionRow = FormQuestionRow & { period_id: string };

/**
 * Returns the rows with `progress` set on tasks in progress (`draft`).
 * Progress is extra information: if it cannot be read, the rows are returned
 * without it and the list shows "Devam ediyor" alone.
 */
export async function withDraftProgress(
  supabase: SupabaseClient,
  rows: RawAssignmentRow[],
): Promise<RawAssignmentRow[]> {
  // Soru sayısı her görev için gerekir (görev kartı "N soru" ve ilerleme çubuğu);
  // yanıtlar yalnız yarım kalmış görevlerde okunur.
  const drafts = rows.filter((row) => row.status === "draft" || row.status === "not_completed");
  if (rows.length === 0) return rows;

  try {
    const periodIds = [...new Set(rows.map((row) => row.periodId))];
    const questionsResult = await supabase
      .schema("deg360")
      .from("period_questions")
      .select("id, body, position, question_type, rater_types, period_id")
      .in("period_id", periodIds);
    if (questionsResult.error) throw new Error(questionsResult.error.message);
    const questionRows = (questionsResult.data ?? []) as PeriodQuestionRow[];

    let optionRows: FormOptionRow[] = [];
    if (questionRows.length > 0) {
      const optionsResult = await supabase
        .schema("deg360")
        .from("question_options")
        .select("id, period_question_id, label, position, score, next_question_id, ends_form")
        .in(
          "period_question_id",
          questionRows.map((row) => row.id),
        );
      if (optionsResult.error) throw new Error(optionsResult.error.message);
      optionRows = optionsResult.data ?? [];
    }

    // The responses table is closed by RLS; the rater's own answers come only
    // through deg360.get_my_responses.
    const responsesByAssignment = new Map(
      await Promise.all(
        drafts.map(async (row) => {
          const { data, error } = await supabase
            .schema("deg360")
            .rpc("get_my_responses", { p_assignment_id: row.id });
          if (error) throw new Error(error.message);
          const responses: MyResponseRow[] = data ?? [];
          return [row.id, responses.map(toFormResponseRow)] as const;
        }),
      ),
    );

    return rows.map((row) => {
      const progress = computeAssignmentProgress(
        row.raterType,
        questionRows.filter((question) => question.period_id === row.periodId),
        optionRows,
        responsesByAssignment.get(row.id) ?? [],
      );
      // Gönderilmiş görevde tüm gösterilen sorular yanıtlanmıştır.
      if (row.status === "completed") return { ...row, progress: { answered: progress.total, total: progress.total } };
      if (row.status === "pending") return { ...row, progress: { answered: 0, total: progress.total } };
      return { ...row, progress };
    });
  } catch (error) {
    console.error("Failed to load progress of tasks in progress", error);
    return rows;
  }
}
