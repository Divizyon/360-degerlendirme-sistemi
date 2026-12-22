// REV23 – which evaluation types make up the overall period score and with what
// weight. Pure: no React or database imports. Only explains the existing rule
// (calculate-overall-score.ts): overall = Σ (type score × weight / 100) over
// the period's weighted types; types without a weight do not count. The rule
// itself is not changed here.
//
// No rater-count threshold hides a score (PO, 22 Aralık 2026). "hidden" stays
// only for a score the database still returns as hidden without a number; it
// never passes a number on and the weights are not spread to other types.

import { EVALUATION_TYPE_LABELS } from "./load-results";
import { MY_TYPE_SCORE_ORDER } from "./my-period-scores";

/** A type score as the results pages already hold it (MyTypeScore fits). */
export type BreakdownTypeScore =
  | { type: string; status: "scored"; score: number }
  | { type: string; status: "hidden" };

export type BreakdownWeight = { typeId: string; weight: number };

export type WeightBreakdownRow =
  | {
      kind: "included";
      type: string;
      label: string;
      /** Percent, 0–100. */
      weight: number;
      score: { status: "scored"; value: number } | { status: "hidden" } | { status: "missing" };
    }
  | { kind: "excluded"; type: string; label: string; score: number | null };

export type WeightBreakdown = {
  rows: WeightBreakdownRow[];
  /** An included type's score is hidden by the database (no number returned). */
  peerHidden: boolean;
  /** An included type has no score, so the overall score cannot be computed. */
  hasMissing: boolean;
};

const TOTAL_WEIGHT = 100;
// Decimal weights (33,3 + 33,3 + 33,4) may drift a little when summed.
const WEIGHT_TOLERANCE = 1e-6;

function orderOf(type: string): number {
  const index = (MY_TYPE_SCORE_ORDER as readonly string[]).indexOf(type);
  return index === -1 ? MY_TYPE_SCORE_ORDER.length : index;
}

function labelOf(type: string): string {
  return EVALUATION_TYPE_LABELS[type] ?? type;
}

/**
 * Builds the breakdown, or null when the weights are not a complete set
 * (empty, invalid or not adding up to 100). A partial set would show a wrong
 * picture, so nothing is shown then.
 */
export function buildWeightBreakdown(
  typeScores: readonly BreakdownTypeScore[],
  weights: readonly BreakdownWeight[] | null | undefined,
): WeightBreakdown | null {
  if (!weights || weights.length === 0) return null;

  const seen = new Set<string>();
  let total = 0;
  for (const { typeId, weight } of weights) {
    if (seen.has(typeId) || !Number.isFinite(weight) || weight <= 0) return null;
    seen.add(typeId);
    total += weight;
  }
  if (Math.abs(total - TOTAL_WEIGHT) > WEIGHT_TOLERANCE) return null;

  const scoreOf = new Map(typeScores.map((item) => [item.type, item]));

  const included: WeightBreakdownRow[] = weights
    .map(({ typeId, weight }) => {
      const item = scoreOf.get(typeId);
      const score =
        item === undefined
          ? ({ status: "missing" } as const)
          : item.status === "hidden"
            ? ({ status: "hidden" } as const)
            : ({ status: "scored", value: item.score } as const);
      return { kind: "included" as const, type: typeId, label: labelOf(typeId), weight, score };
    })
    .toSorted((a, b) => orderOf(a.type) - orderOf(b.type));

  // Decision #91: every evaluation type may be weighted, so all six are listed;
  // a type without a weight shows as not counting, with its score if it has one.
  const excludedTypes = [
    ...new Set<string>([...MY_TYPE_SCORE_ORDER, ...typeScores.map((item) => item.type)]),
  ].filter((type) => !seen.has(type));
  const excluded: WeightBreakdownRow[] = excludedTypes
    .map((type) => {
      const item = scoreOf.get(type);
      return {
        kind: "excluded" as const,
        type,
        label: labelOf(type),
        score: item?.status === "scored" ? item.score : null,
      };
    })
    .toSorted((a, b) => orderOf(a.type) - orderOf(b.type));

  return {
    rows: [...included, ...excluded],
    peerHidden: included.some((row) => row.kind === "included" && row.score.status === "hidden"),
    hasMissing: included.some((row) => row.kind === "included" && row.score.status === "missing"),
  };
}

/** "%20", "%33,3" */
export function formatWeight(weight: number): string {
  return `%${weight.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;
}
