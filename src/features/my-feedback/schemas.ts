import { z } from "zod";

import { commentKindSchema } from "@/lib/comment-kinds";

export const feedbackRaterTypeSchema = z.enum(["member_to_mentor", "member_to_program_team"]);
export type FeedbackRaterType = z.infer<typeof feedbackRaterTypeSchema>;

/** Nullable sayısal alan: null değeri sıfıra çevrilmeden null kalır. */
const nullableScoreSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "number") return value;
    if (typeof value === "string") return Number(value);
    return value;
  },
  z.number().finite().nullable(),
);

/** Yalnızca beklenen alanları alır; bilinmeyen alanlar (kimlik, tarih vb.) atılır. */
export const feedbackPeriodRowsSchema = z.array(
  z.object({
    period_id: z.string(),
    rater_type: feedbackRaterTypeSchema,
  }),
);

export const feedbackSummaryRowsSchema = z.array(
  z.object({
    rater_type: feedbackRaterTypeSchema,
    has_feedback: z.boolean(),
  }),
);

export const feedbackScoreRowsSchema = z.array(
  z.object({
    competency_id: z.string().nullable(),
    avg_score: nullableScoreSchema,
  }),
);

/** get_my_feedback_comments_v3: yetkinlik, tür ve metin; kimlik alanları atılır (anonim). */
export const feedbackCommentRowsSchema = z.array(
  z.object({
    competency_id: z.string().nullable().optional(),
    competency_name: z.string().nullable().optional(),
    comment_kind: commentKindSchema,
    text_answer: z.string(),
  }),
);

export const periodMetaRowsSchema = z.array(
  z.object({
    id: z.string(),
    sprint_id: z.number().nullable(),
    team_id: z.number().nullable(),
    published_at: z.string().nullable(),
  }),
);

export const sprintRowsSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
    starts_on: z.string().nullable().optional(),
  }),
);

export const teamRowsSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
  }),
);

export const competencyRowsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
  }),
);

export const periodUuidSchema = z.guid();
