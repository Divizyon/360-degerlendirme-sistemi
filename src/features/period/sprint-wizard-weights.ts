// Sprint wizard, Kontrol step: scoring weights (Efe, 21 Ara; competencies: PO, 23 Ara). Used by the
// real result calculation (results/build-period-results.ts):
// - Type weights: how much each scored type counts in the overall score
//   (deg360.period_type_weights, total 100). Only the types the system scores from
//   answers: Öz, Akran, Mentor (ANSWER_EVALUATION_TYPES). No program team (not in
//   evaluation_type), no Teknik (its score comes from outside).
// - Competency weights: how much each competency counts inside a type's score
//   (deg360.period_competency_weights, total 100). One weight per competency, the same in
//   every type; a type that does not ask a competency shares its weight out (calculation).
// - Questions have no weight of their own: inside a competency they count the same
//   (period_questions.weight keeps its database default, 1).
// - Dahil/Hariç is read only: scale and multiple choice count, open ended does not
//   (no column for more, a migration would be needed).
// Every new period of the wizard gets the same weights.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import type { EvaluationTypeKey } from "./evaluation-types";
import { typeQuestionIds, type SprintWizardQuestionPool, type SprintWizardSelectedQuestions } from "./sprint-wizard-forms";

/** Wizard types scored into the overall score; key = evaluation_type = the scored rater_type. */
export const WEIGHTED_TYPE_KEYS = ["self", "teammate", "mentor"] as const satisfies readonly EvaluationTypeKey[];
export type WeightedTypeKey = (typeof WEIGHTED_TYPE_KEYS)[number];

/** Typed values (text, as in the inputs); a missing key shows its default. */
export type SprintWizardTypeWeights = Partial<Record<WeightedTypeKey, string>>;
/** Competency id → typed weight; a missing id shows its default. */
export type SprintWizardCompetencyWeights = Readonly<Record<string, string>>;

export const TOTAL_WEIGHT = 100;
/** Same as the period's own weights page (evaluation-weights): 20 / 40 / 40. */
const DEFAULT_THREE_TYPE_WEIGHTS: Record<WeightedTypeKey, number> = { self: 20, teammate: 40, mentor: 40 };
const COMPETENCY_TOTAL_SUBJECT = "Yetkinlik ağırlıklarının";
const SCORED_QUESTION_TYPES = ["scale", "multiple_choice"];

export const WEIGHT_MESSAGES = {
  range: "Ağırlık 0'dan büyük, en fazla 100 olmalıdır.",
  competencyRange: "Yetkinlik ağırlığı 0'dan büyük, en fazla 100 olmalıdır.",
  saveFailed: "Puan ağırlıkları kaydedilemedi.",
} as const;

export function isWeightedTypeKey(key: string): key is WeightedTypeKey {
  return (WEIGHTED_TYPE_KEYS as readonly string[]).includes(key);
}

/** The selected types that get a share of the overall score, in the fixed order. */
export function weightedTypeKeys(types: readonly EvaluationTypeKey[]): WeightedTypeKey[] {
  return WEIGHTED_TYPE_KEYS.filter((key) => types.includes(key));
}

/** Hundredths, so 33.33 + 33.33 + 33.34 adds up to exactly 100. */
function cents(value: number): number {
  return Math.round(value * 100);
}

function formatWeight(value: number): string {
  return String(cents(value) / 100);
}

/** "40" / "33,5" / "33.5" → number; anything else → null. */
export function parseWeightText(text: string | undefined): number | null {
  const trimmed = (text ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  return Number(trimmed);
}

function validWeight(value: number | null): value is number {
  return value !== null && value > 0 && value <= TOTAL_WEIGHT;
}

/** n equal shares of 100 in hundredths; the last one takes the rest (33.33, 33.33, 33.34). */
function equalShares(n: number): number[] {
  if (n <= 0) return [];
  const share = Math.floor((TOTAL_WEIGHT * 100) / n);
  return Array.from({ length: n }, (_, index) =>
    index === n - 1 ? (TOTAL_WEIGHT * 100 - share * (n - 1)) / 100 : share / 100,
  );
}

/** 20 / 40 / 40 for all three; otherwise equal shares (50 / 50, 100). */
export function defaultTypeWeights(keys: readonly WeightedTypeKey[]): Record<WeightedTypeKey, string> {
  const result = {} as Record<WeightedTypeKey, string>;
  const shares = keys.length === WEIGHTED_TYPE_KEYS.length ? keys.map((key) => DEFAULT_THREE_TYPE_WEIGHTS[key]) : equalShares(keys.length);
  keys.forEach((key, index) => {
    result[key] = formatWeight(shares[index]);
  });
  return result;
}

/** The value each weighted type shows: the typed one, else the default. */
export function effectiveTypeWeights(
  types: readonly EvaluationTypeKey[],
  typed: SprintWizardTypeWeights,
): Record<WeightedTypeKey, string> {
  const keys = weightedTypeKeys(types);
  const defaults = defaultTypeWeights(keys);
  const result = {} as Record<WeightedTypeKey, string>;
  for (const key of keys) result[key] = typed[key] ?? defaults[key];
  return result;
}

/** Sum of the valid values, for the "Toplam" line. */
export function weightTotal(values: Readonly<Record<string, string>>): number {
  return Object.values(values).reduce<number>((sum, text) => sum + (parseWeightText(text) ?? 0), 0);
}

function totalMessage(total: number, subject = "Ağırlıkların"): string {
  return `${subject} toplamı %${TOTAL_WEIGHT} olmalıdır (şu an %${formatWeight(total).replace(".", ",")}).`;
}

/** First problem of the type weights, or null (no weighted type: nothing to check). */
export function typeWeightsError(types: readonly EvaluationTypeKey[], typed: SprintWizardTypeWeights): string | null {
  const values = effectiveTypeWeights(types, typed);
  const texts = Object.values(values);
  if (texts.length === 0) return null;
  if (texts.some((text) => !validWeight(parseWeightText(text)))) return WEIGHT_MESSAGES.range;
  const total = weightTotal(values);
  return cents(total) === TOTAL_WEIGHT * 100 ? null : totalMessage(total);
}

// ------------------------------------------------------------- competencies

export function isScoredQuestionType(questionType: string | undefined): boolean {
  return questionType !== undefined && SCORED_QUESTION_TYPES.includes(questionType);
}

export type ScoredCompetency = { id: string; name: string };

/**
 * The competencies that count in the participant's score, in question order: those of the
 * scored questions the selected weighted types ask in the scored relation (Mentor: Mentor →
 * Üye; Üye → Mentor is about the mentor and not in the participant's score).
 */
export function scoredCompetencies(
  types: readonly EvaluationTypeKey[],
  pool: SprintWizardQuestionPool,
  selected: SprintWizardSelectedQuestions,
): ScoredCompetency[] {
  const byId = new Map(pool.map((question) => [question.id, question]));
  const found = new Map<string, ScoredCompetency>();
  for (const typeKey of weightedTypeKeys(types)) {
    for (const id of typeQuestionIds(pool, selected, typeKey)) {
      const question = byId.get(id);
      if (!question || !question.raterTypes.includes(typeKey) || !isScoredQuestionType(question.questionType)) continue;
      const { competencyId, competencyName } = question;
      if (competencyId && !found.has(competencyId)) {
        found.set(competencyId, { id: competencyId, name: competencyName ?? "Yetkinlik" });
      }
    }
  }
  return [...found.values()];
}

/** The value each competency shows and saves: the typed one, else an equal share. */
export function effectiveCompetencyWeights(
  competencies: readonly ScoredCompetency[],
  typed: SprintWizardCompetencyWeights,
): Record<string, string> {
  const shares = equalShares(competencies.length);
  return Object.fromEntries(competencies.map(({ id }, index) => [id, typed[id] ?? formatWeight(shares[index])]));
}

/** First problem of the competency weights, or null (no scored competency: nothing to check). */
export function competencyWeightsError(
  competencies: readonly ScoredCompetency[],
  typed: SprintWizardCompetencyWeights,
): string | null {
  if (competencies.length === 0) return null;
  const values = effectiveCompetencyWeights(competencies, typed);
  if (Object.values(values).some((text) => !validWeight(parseWeightText(text)))) return WEIGHT_MESSAGES.competencyRange;
  const total = weightTotal(values);
  return cents(total) === TOTAL_WEIGHT * 100 ? null : totalMessage(total, COMPETENCY_TOTAL_SUBJECT);
}

// ---------------------------------------------------------------- saving

export type SprintWizardWeightsInput = {
  typeWeights: { evaluationType: WeightedTypeKey; weight: number }[];
  competencyWeights: { competencyId: string; weight: number }[];
};

/** What the wizard saves into every new period (only called when nothing blocks saving). */
export function weightsToSave(
  types: readonly EvaluationTypeKey[],
  typedTypes: SprintWizardTypeWeights,
  competencies: readonly ScoredCompetency[],
  typedCompetencies: SprintWizardCompetencyWeights,
): SprintWizardWeightsInput {
  const typeValues = effectiveTypeWeights(types, typedTypes);
  const competencyValues = effectiveCompetencyWeights(competencies, typedCompetencies);
  return {
    typeWeights: weightedTypeKeys(types).map((key) => ({
      evaluationType: key,
      weight: parseWeightText(typeValues[key]) ?? 0,
    })),
    competencyWeights: competencies.map(({ id }) => ({
      competencyId: id,
      weight: parseWeightText(competencyValues[id]) ?? 0,
    })),
  };
}

const weightValue = z.number().gt(0, { error: WEIGHT_MESSAGES.range }).max(TOTAL_WEIGHT, { error: WEIGHT_MESSAGES.range });

export const sprintWizardWeightsSchema = z.object({
  typeWeights: z
    .array(z.object({ evaluationType: z.enum(WEIGHTED_TYPE_KEYS), weight: weightValue }))
    .max(WEIGHTED_TYPE_KEYS.length)
    .superRefine((weights, ctx) => {
      if (weights.length === 0) return;
      if (new Set(weights.map((w) => w.evaluationType)).size !== weights.length) {
        ctx.addIssue({ code: "custom", message: "Aynı değerlendirme türü birden fazla kez seçilemez." });
      }
      const total = weights.reduce((sum, w) => sum + w.weight, 0);
      if (cents(total) !== TOTAL_WEIGHT * 100) ctx.addIssue({ code: "custom", message: totalMessage(total) });
    }),
  competencyWeights: z
    .array(z.object({ competencyId: z.guid(), weight: weightValue }))
    .max(500)
    .superRefine((weights, ctx) => {
      if (weights.length === 0) return;
      if (new Set(weights.map((w) => w.competencyId)).size !== weights.length) {
        ctx.addIssue({ code: "custom", message: "Aynı yetkinliğe birden fazla ağırlık verilemez." });
      }
      const total = weights.reduce((sum, w) => sum + w.weight, 0);
      if (cents(total) !== TOTAL_WEIGHT * 100) {
        ctx.addIssue({ code: "custom", message: totalMessage(total, COMPETENCY_TOTAL_SUBJECT) });
      }
    }),
});

export interface SaveSprintWizardWeightsDeps {
  /** Session and the permission to write the weights (type and competency: the same one). */
  authorize(): Promise<{ ok: true } | { ok: false; message: string }>;
  /** The period's status and the competencies its questions ask. Null: no such period. */
  readPeriod(periodId: string): Promise<{ status: string; competencyIds: string[] } | null>;
  writeCompetencyWeights(periodId: string, rows: { competencyId: string; weight: number }[]): Promise<void>;
  writeTypeWeights(periodId: string, rows: { evaluationType: WeightedTypeKey; weight: number }[]): Promise<void>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

/**
 * Writes the wizard's weights into one new (draft) period: the competency weights, then the
 * type weights. Permission first, then the input (same schema as the screen), then the
 * period. A competency the period does not ask is refused: its share would count nowhere.
 */
export async function saveSprintWizardWeights(
  periodId: unknown,
  input: unknown,
  deps: SaveSprintWizardWeightsDeps,
): Promise<ActionResult> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const id = periodIdSchema.safeParse(periodId);
    const parsed = sprintWizardWeightsSchema.safeParse(input);
    if (!id.success || !parsed.success) {
      return { ok: false, message: parsed.error?.issues[0]?.message ?? WEIGHT_MESSAGES.saveFailed };
    }

    const period = await deps.readPeriod(id.data);
    if (!period || period.status !== "draft") return { ok: false, message: WEIGHT_MESSAGES.saveFailed };

    const { competencyWeights } = parsed.data;
    const asked = new Set(period.competencyIds);
    if (competencyWeights.some((row) => !asked.has(row.competencyId))) {
      return { ok: false, message: WEIGHT_MESSAGES.saveFailed };
    }
    if (competencyWeights.length > 0) await deps.writeCompetencyWeights(id.data, competencyWeights);
    if (parsed.data.typeWeights.length > 0) await deps.writeTypeWeights(id.data, parsed.data.typeWeights);
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: WEIGHT_MESSAGES.saveFailed };
  }
}
