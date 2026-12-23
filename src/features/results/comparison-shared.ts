// Shared pure helpers for Epic 2 result comparisons (US 2.3.1, US 2.3.2, US 2.3.4).
// No rater-count threshold: no score is hidden because of few raters (PO, 22 Aralık 2026).

import type { Database } from "@/types/database";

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

/** What the comparison pages need to put periods in order. */
type OrderedPeriod = { title: string | null; startsAt: string; endsAt?: string | null };

/** The date a period stands at: its end, or its start when the end is missing. */
export function periodEndIso(period: OrderedPeriod): string {
  return period.endsAt || period.startsAt;
}

/**
 * Oldest first: by end, then start, then name. Not by publication (Efe, 23 Ara): results of several
 * sprints can be published on the same day, which showed a later sprint as the earlier one.
 */
export function comparePeriods(a: OrderedPeriod, b: OrderedPeriod): number {
  return (
    Date.parse(periodEndIso(a)) - Date.parse(periodEndIso(b)) ||
    Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
    (a.title ?? "").localeCompare(b.title ?? "", "tr", { numeric: true })
  );
}

export type DeltaComputation =
  | { comparable: true; delta: number; isProgress: boolean }
  | { comparable: false; delta: null; isProgress: false; reason: "missing" | "scale_mismatch" };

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
}): DeltaComputation {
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

/** The comparison pages. The peer and baseline pages are opened from "Gelişim karşılaştırması" and lead back to it. */
export const GROWTH_COMPARISON_PATH = "/karsilastirma/gelisim";
export const PEER_COMPARISON_PATH = "/karsilastirma/akran";
export const BASELINE_COMPARISON_PATH = "/karsilastirma/baslangic";
