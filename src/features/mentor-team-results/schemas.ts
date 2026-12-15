import { z } from "zod";

/** Nullable sayısal puan: null değeri sıfıra çevrilmeden null kalır. */
const nullableScoreSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "number") return value;
    if (typeof value === "string") return Number(value);
    return value;
  },
  z.number().finite().nullable(),
);

/** Nullable tam sayı kimlik (bigint/integer): null değeri sıfıra çevrilmez. */
const nullableIntSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "number") return value;
    if (typeof value === "string") return Number(value);
    return value;
  },
  z.number().int().nullable(),
);

/** Yalnızca beklenen alanları alır; bilinmeyen alanlar (kimlik, tarih vb.) atılır. */
export const mentorTeamPeriodRowsSchema = z.array(
  z.object({
    period_id: z.string(),
    sprint_id: nullableIntSchema,
    team_id: nullableIntSchema,
    published_at: z.string().nullable(),
  }),
);

export const mentorTeamScoreRowsSchema = z.array(
  z.object({
    competency_id: z.string().nullable(),
    rater_type: z.string().nullable(),
    score: nullableScoreSchema,
    participant_count: z.coerce.number().int().nonnegative(),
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
