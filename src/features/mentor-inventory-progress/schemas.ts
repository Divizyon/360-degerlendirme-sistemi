// US 9.2.2: Supabase'den gelen envanter gelişimi satırlarının şemaları.
import { z } from "zod";

/** deg360.get_inventory_section_progress satırı (yalnızca kullanılan alanlar). */
export const sectionProgressRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    iteration_id: z.number(),
    team_id: z.number().nullable(),
    section: z.string(),
    section_position: z.number(),
    baseline_score: z.number().nullable(),
    end_score: z.number().nullable(),
    inventory_gap: z.number().nullable(),
    compared_question_count: z.number(),
    // Sprint bazında envanter (veri #347): çifti ayıran dönemler. Seçimi kullanan ekranlar okur; diğerleri yok sayar.
    baseline_period_id: z.string().nullable().optional(),
    end_period_id: z.string().nullable().optional(),
  }),
);

/** deg360.get_inventory_answer_changes satırı (yalnızca kullanılan alanlar). */
export const answerChangeRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    iteration_id: z.number(),
    section: z.string(),
    position: z.number(),
    inventory_question_id: z.string(),
    question_text: z.string(),
    baseline_answers: z.array(z.string()).nullable(),
    end_answers: z.array(z.string()).nullable(),
    is_changed: z.boolean().nullable(),
  }),
);

export const userRowsSchema = z.array(z.object({ id: z.string(), name: z.string(), surname: z.string() }));

export const namedRowsSchema = z.array(z.object({ id: z.number(), name: z.string() }));

export const participantIdSchema = z.guid();

export type SectionProgressRow = z.infer<typeof sectionProgressRowsSchema>[number];
export type AnswerChangeRow = z.infer<typeof answerChangeRowsSchema>[number];
