// Turns period_questions rows (with their question_options) into the shape the
// routing rules use (US 1.2.2). Rows are checked with Zod, like the rest of
// the period question code; a row in an unexpected shape is a bug.

import { z } from "zod";

import { isRaterType } from "@/lib/rater-types";

import type { RoutingQuestion } from "./routing-rules";

/** The columns to select for routing: `period_questions` + embedded options. */
export const ROUTING_QUESTION_COLUMNS =
  "id, position, question_type, rater_types, question_options!question_options_period_question_id_fkey(id, next_question_id, ends_form)";

const routingRowsSchema = z.array(
  z.object({
    id: z.string(),
    position: z.number(),
    question_type: z.enum(["scale", "multiple_choice", "open_ended", "true_false"]),
    // Values added to the enum later are skipped rather than breaking the page.
    rater_types: z.array(z.string()),
    question_options: z.array(
      z.object({ id: z.string(), next_question_id: z.string().nullable(), ends_form: z.boolean() }),
    ),
  }),
);

export function toRoutingQuestions(rows: unknown): RoutingQuestion[] {
  return routingRowsSchema.parse(rows).map((row) => ({
    id: row.id,
    position: row.position,
    questionType: row.question_type,
    relations: row.rater_types.filter(isRaterType),
    options: row.question_options.map((option) => ({
      id: option.id,
      nextQuestionId: option.next_question_id,
      endsForm: option.ends_form,
    })),
  }));
}
