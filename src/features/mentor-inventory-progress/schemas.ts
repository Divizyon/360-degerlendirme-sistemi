// US 9.2.2: Supabase'den gelen envanter gelişimi satırlarının şemaları.
import { z } from "zod";

/** Satırın eşlenen başlangıç ve bitiş dönemleri; olmayan taraf null. */
const pairIds = {
  baseline_period_id: z.string().nullish(),
  end_period_id: z.string().nullish(),
};

/** deg360.get_inventory_section_progress satırı (yalnızca kullanılan alanlar). */
export const sectionProgressRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    iteration_id: z.number(),
    team_id: z.number().nullable(),
    ...pairIds,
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
    ...pairIds,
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

/** Envanter dönemi → sprint; aynı ekibin birden çok envanter çiftini adlandırmak için. */
export const periodSprintRowsSchema = z.array(
  z.object({ period_id: z.string(), sprint_name: z.string(), starts_on: z.string().nullable() }),
);
export type PeriodSprintRow = z.infer<typeof periodSprintRowsSchema>[number];
