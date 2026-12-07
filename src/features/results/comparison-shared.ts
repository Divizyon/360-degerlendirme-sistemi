// Shared pure helpers for Epic 2 result comparisons (US 2.3.1, US 2.3.2, US 2.3.4).
// Reuses anonymity threshold constants from `result-rows.ts` without duplicating rules.

import type { Role } from "@/lib/auth/roles";
import type { Database } from "@/types/database";

import {
  ANONYMOUS_RELATIONS,
  MIN_ANONYMOUS_RATER_COUNT,
} from "./result-rows";

export type DbPeriodSource = Database["deg360"]["Enums"]["period_source"];
export type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];
export type DbResultStatus = Database["deg360"]["Enums"]["result_status"];
export type DbRaterType = Database["deg360"]["Enums"]["rater_type"];

/** Minimum positive delta (points on a 1–5 scale) marked with "İlerleme" (US 2.3.1 AC3). */
export const PROGRESS_DELTA_THRESHOLD = 0.5;

export const PROGRESS_LABEL = "İlerleme";
export const INCOMPARABLE_LABEL = "Karşılaştırılamaz";

/** Standard 1–5 Likert scale identifier used by system periods when no custom scale is recorded. */
export const DEFAULT_SCALE_KEY = "1-5";

export const PERIOD_SOURCE_LABELS: Record<DbPeriodSource, string> = {
  system: "360° Sistem",
  baseline_inventory: "Başlangıç envanteri",
  peer_import: "Google Forms (akran aktarımı)",
  end_inventory: "Bitiş envanteri",
};

/** Rounds a numeric score or delta to 2 decimal places without float artifacts. */
export function roundTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Only authorized program team members may see scores hidden by the anonymity
 * threshold (`hidden_by_threshold` / `< 3` raters on teammate).
 */
export function canRevealThresholdHidden(role: Role): boolean {
  return role === "program_ekibi";
}

/**
 * Checks whether an anonymous relation result must be withheld from the viewer.
 * Mirrors the single source of truth in `result-rows.ts`.
 */
export function isHiddenFromViewer(input: {
  raterType: DbRaterType | null;
  raterCount: number;
  hiddenByThreshold: boolean;
  viewerRole: Role;
}): boolean {
  if (canRevealThresholdHidden(input.viewerRole)) return false;
  if (input.hiddenByThreshold) return true;
  if (
    input.raterType !== null &&
    (ANONYMOUS_RELATIONS as ReadonlySet<string>).has(input.raterType) &&
    input.raterCount < MIN_ANONYMOUS_RATER_COUNT
  ) {
    return true;
  }
  return false;
}

export type DeltaComputation =
  | { comparable: true; delta: number; isProgress: boolean }
  | { comparable: false; delta: null; isProgress: false; reason: "missing" | "scale_mismatch" | "hidden" };

/**
 * Computes `current - baseline` only when both scores exist and share the exact
 * same non-null scale (US 2.3.1 AC2, AC3, AC5; US 2.3.2 AC2, AC5).
 * Missing scores are never treated as zero.
 */
export function computeScoreDelta(input: {
  baselineScore: number | null;
  currentScore: number | null;
  baselineScaleKey: string | null;
  currentScaleKey: string | null;
  hidden?: boolean;
}): DeltaComputation {
  if (input.hidden) {
    return { comparable: false, delta: null, isProgress: false, reason: "hidden" };
  }
  if (input.baselineScore === null || input.currentScore === null) {
    return { comparable: false, delta: null, isProgress: false, reason: "missing" };
  }
  if (
    input.baselineScaleKey === null ||
    input.currentScaleKey === null ||
    input.baselineScaleKey !== input.currentScaleKey
  ) {
    return {
      comparable: false,
      delta: null,
      isProgress: false,
      reason: "scale_mismatch",
    };
  }

  const delta = roundTwoDecimals(input.currentScore - input.baselineScore);
  return {
    comparable: true,
    delta,
    isProgress: delta >= PROGRESS_DELTA_THRESHOLD,
  };
}

const TR_NUMBER_FORMATTER = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const TR_DATE_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatScoreValue(score: number | null): string {
  if (score === null) return "—";
  return TR_NUMBER_FORMATTER.format(score);
}

/** Formats signed difference per Design Rules Section 7: `+0,50` / `−0,30` / `0,00`. */
export function formatSignedDelta(delta: number | null): string {
  if (delta === null) return INCOMPARABLE_LABEL;
  if (delta > 0) return `+${TR_NUMBER_FORMATTER.format(delta)}`;
  if (delta < 0) return `−${TR_NUMBER_FORMATTER.format(Math.abs(delta))}`;
  return TR_NUMBER_FORMATTER.format(0);
}

export function formatTurkishDate(isoString: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return TR_DATE_FORMATTER.format(date);
}
