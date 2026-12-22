// Sprint wizard, Kontrol step: scoring weights (Efe, 21 Ara). Wired into the real
// result calculation (results/build-period-results.ts), nothing new in the database:
// - Type weights: how much each scored type counts in the overall score
//   (deg360.period_type_weights, total 100). Only the types the system scores from
//   answers: Öz, Akran, Mentor (ANSWER_EVALUATION_TYPES). No program team (not in
//   evaluation_type), no Teknik (its score comes from outside).
// - Question weights: deg360.period_questions.weight. A type's score is the
//   weight-averaged score of its questions, so weights inside each type and
//   competency add up to 100 and every competency counts the same. A question
//   has one weight even when several types ask it (one copy per period), so it
//   shows the same value everywhere; a group that cannot reach 100 because of a
//   shared question says which one.
// - Dahil/Hariç is read only: scale and multiple choice count, open ended does not
//   (no column for more, a migration would be needed).
// Every new period of the wizard gets the same weights.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import { typeQuestionIds, type SprintWizardQuestionPool, type SprintWizardSelectedQuestions } from "./sprint-wizard-forms";

/** Wizard types scored into the overall score; key = evaluation_type = the scored rater_type. */
export const WEIGHTED_TYPE_KEYS = ["self", "teammate", "mentor"] as const satisfies readonly EvaluationTypeKey[];
export type WeightedTypeKey = (typeof WEIGHTED_TYPE_KEYS)[number];

/** Typed values (text, as in the inputs); a missing key shows its default. */
export type SprintWizardTypeWeights = Partial<Record<WeightedTypeKey, string>>;
/** Bank question id → typed weight; a missing id shows its default. */
export type SprintWizardQuestionWeights = Readonly<Record<string, string>>;

export const TOTAL_WEIGHT = 100;
/** Same as the period's own weights page (evaluation-weights): 20 / 40 / 40. */
const DEFAULT_THREE_TYPE_WEIGHTS: Record<WeightedTypeKey, number> = { self: 20, teammate: 40, mentor: 40 };
const SCORED_QUESTION_TYPES = ["scale", "multiple_choice"];
const NO_COMPETENCY = "Yetkinlik yok";

export const WEIGHT_MESSAGES = {
  range: "Ağırlık 0'dan büyük, en fazla 100 olmalıdır.",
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
export function typeWeightTotal(values: Partial<Record<WeightedTypeKey, string>>): number {
  return Object.values(values).reduce((sum, text) => sum + (parseWeightText(text) ?? 0), 0);
}

function totalMessage(total: number, prefix = ""): string {
  return `${prefix}Ağırlıkların toplamı %${TOTAL_WEIGHT} olmalıdır (şu an %${formatWeight(total).replace(".", ",")}).`;
}

/** First problem of the type weights, or null (no weighted type: nothing to check). */
export function typeWeightsError(types: readonly EvaluationTypeKey[], typed: SprintWizardTypeWeights): string | null {
  const values = effectiveTypeWeights(types, typed);
  const texts = Object.values(values);
  if (texts.length === 0) return null;
  if (texts.some((text) => !validWeight(parseWeightText(text)))) return WEIGHT_MESSAGES.range;
  const total = typeWeightTotal(values);
  return cents(total) === TOTAL_WEIGHT * 100 ? null : totalMessage(total);
}

// ---------------------------------------------------------------- questions

export function isScoredQuestionType(questionType: string | undefined): boolean {
  return questionType !== undefined && SCORED_QUESTION_TYPES.includes(questionType);
}

/** A type's scored questions about one competency; their weights add up to 100. */
export type ScoringGroup = {
  typeKey: WeightedTypeKey;
  competency: string;
  questionIds: string[];
};

/**
 * The groups the weights are checked in: for each selected weighted type, the scored
 * questions it asks in the scored relation (Mentor: Mentor → Üye; Üye → Mentor is about
 * the mentor and not in the participant's score), grouped by competency in question order.
 */
export function scoringGroups(
  types: readonly EvaluationTypeKey[],
  pool: SprintWizardQuestionPool,
  selected: SprintWizardSelectedQuestions,
): ScoringGroup[] {
  const byId = new Map(pool.map((question) => [question.id, question]));
  const groups: ScoringGroup[] = [];
  for (const typeKey of weightedTypeKeys(types)) {
    const byCompetency = new Map<string, string[]>();
    for (const id of typeQuestionIds(pool, selected, typeKey)) {
      const question = byId.get(id);
      if (!question || !question.raterTypes.includes(typeKey) || !isScoredQuestionType(question.questionType)) continue;
      const competency = question.competencyName ?? NO_COMPETENCY;
      byCompetency.set(competency, [...(byCompetency.get(competency) ?? []), id]);
    }
    for (const [competency, questionIds] of byCompetency) groups.push({ typeKey, competency, questionIds });
  }
  return groups;
}

/** Equal shares inside each group; a question in several groups keeps its first share. */
export function defaultQuestionWeights(groups: readonly ScoringGroup[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const group of groups) {
    const shares = equalShares(group.questionIds.length);
    group.questionIds.forEach((id, index) => {
      result[id] ??= formatWeight(shares[index]);
    });
  }
  return result;
}

/** The weight every scored question shows and saves: typed, else default. */
export function effectiveQuestionWeights(
  groups: readonly ScoringGroup[],
  typed: SprintWizardQuestionWeights,
): Record<string, string> {
  const result = defaultQuestionWeights(groups);
  for (const id of Object.keys(result)) {
    if (typed[id] !== undefined) result[id] = typed[id];
  }
  return result;
}

function groupLabel(group: Pick<ScoringGroup, "typeKey" | "competency">): string {
  return `${evaluationTypeOf(group.typeKey).label} • ${group.competency}`;
}

function shortBody(body: string | undefined): string {
  if (!body) return "bir soru";
  return body.length > 60 ? `«${body.slice(0, 57)}…»` : `«${body}»`;
}

export type WeightProblem = { typeKey: WeightedTypeKey; message: string };

/**
 * One line per group whose weights are wrong: a value out of range, or a total other than
 * 100. A wrong total that involves a question shared with another type names it, since its
 * weight is the same there and may be why both cannot reach 100.
 */
export function questionWeightProblems(
  groups: readonly ScoringGroup[],
  typed: SprintWizardQuestionWeights,
  pool: SprintWizardQuestionPool,
): WeightProblem[] {
  const values = effectiveQuestionWeights(groups, typed);
  const typesOf = new Map<string, WeightedTypeKey[]>();
  for (const group of groups) {
    for (const id of group.questionIds) typesOf.set(id, [...(typesOf.get(id) ?? []), group.typeKey]);
  }
  const bodies = new Map(pool.map((question) => [question.id, question.body]));
  const problems: WeightProblem[] = [];
  for (const group of groups) {
    const numbers = group.questionIds.map((id) => parseWeightText(values[id]));
    if (numbers.some((value) => !validWeight(value))) {
      problems.push({ typeKey: group.typeKey, message: `${groupLabel(group)}: ${WEIGHT_MESSAGES.range}` });
      continue;
    }
    const total = numbers.reduce<number>((sum, value) => sum + (value ?? 0), 0);
    if (cents(total) === TOTAL_WEIGHT * 100) continue;
    let line = totalMessage(total, `${groupLabel(group)}: `);
    const shared = group.questionIds.find((id) => (typesOf.get(id)?.length ?? 0) > 1);
    if (shared) {
      const others = (typesOf.get(shared) ?? []).filter((key) => key !== group.typeKey);
      line += ` ${shortBody(bodies.get(shared))} sorusu ${others.map((key) => evaluationTypeOf(key).label).join(", ")} türünde de var; ağırlığı her yerde aynıdır.`;
    }
    problems.push({ typeKey: group.typeKey, message: line });
  }
  return problems;
}

// ---------------------------------------------------------------- saving

export type SprintWizardWeightsInput = {
  typeWeights: { evaluationType: WeightedTypeKey; weight: number }[];
  questionWeights: { bankQuestionId: string; weight: number }[];
};

/** What the wizard saves into every new period (only called when nothing blocks saving). */
export function weightsToSave(
  types: readonly EvaluationTypeKey[],
  typedTypes: SprintWizardTypeWeights,
  groups: readonly ScoringGroup[],
  typedQuestions: SprintWizardQuestionWeights,
): SprintWizardWeightsInput {
  const typeValues = effectiveTypeWeights(types, typedTypes);
  const questionValues = effectiveQuestionWeights(groups, typedQuestions);
  return {
    typeWeights: weightedTypeKeys(types).map((key) => ({
      evaluationType: key,
      weight: parseWeightText(typeValues[key]) ?? 0,
    })),
    questionWeights: Object.entries(questionValues).map(([bankQuestionId, text]) => ({
      bankQuestionId,
      weight: parseWeightText(text) ?? 0,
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
  questionWeights: z.array(z.object({ bankQuestionId: z.guid(), weight: weightValue })).max(500),
});

export interface SaveSprintWizardWeightsDeps {
  /** Session and the permissions to write type weights and question weights. */
  authorize(): Promise<{ ok: true } | { ok: false; message: string }>;
  /** The period's status and its question copies (id ↔ bank question). Null: no such period. */
  readPeriod(periodId: string): Promise<{ status: string; questions: { id: string; bankQuestionId: string | null }[] } | null>;
  writeQuestionWeights(rows: { id: string; weight: number }[]): Promise<void>;
  writeTypeWeights(periodId: string, rows: { evaluationType: WeightedTypeKey; weight: number }[]): Promise<void>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

/**
 * Writes the wizard's weights into one new (draft) period: the question weights onto its
 * question copies, then the type weights. Permission first, then the input (same schema
 * as the screen), then the period. A bank question without a copy in the period is skipped.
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

    const copyOf = new Map(
      period.questions.flatMap((question) => (question.bankQuestionId ? [[question.bankQuestionId, question.id] as const] : [])),
    );
    const rows = parsed.data.questionWeights.flatMap((row) => {
      const copyId = copyOf.get(row.bankQuestionId);
      return copyId ? [{ id: copyId, weight: row.weight }] : [];
    });
    if (rows.length > 0) await deps.writeQuestionWeights(rows);
    if (parsed.data.typeWeights.length > 0) await deps.writeTypeWeights(id.data, parsed.data.typeWeights);
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: WEIGHT_MESSAGES.saveFailed };
  }
}
