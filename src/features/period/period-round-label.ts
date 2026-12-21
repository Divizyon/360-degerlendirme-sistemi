// Same sprint, more than one evaluation (Efe, 21 Ara; deg360.periods.round, divizyon-veri 20261221170000).
// One shared label for every screen: "Sprint 3 · 2. değerlendirme". When the sprint + squad has a single
// evaluation the round is not written, so today's labels stay as they are.
// round is not in the generated database types yet; callers read it as a narrow `{ round?: number | null }`.

/** Text of one round: "2. değerlendirme". */
export function roundText(round: number): string {
  return `${round}. değerlendirme`;
}

/** Normalises a round read from the database: missing, zero or broken values count as the first evaluation. */
export function periodRound(period: { round?: number | null }): number {
  const value = period.round;
  return typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : 1;
}

/** Reads round from a database row whose generated type does not have the column yet. */
export function readRound(row: unknown): number {
  if (typeof row !== "object" || row === null || !("round" in row)) return 1;
  const value = (row as { round: unknown }).round;
  return periodRound({ round: typeof value === "number" ? value : null });
}

/**
 * Label of a period inside its sprint. `roundCount` is how many evaluations the same sprint + squad has.
 * With one evaluation (or an unknown count) only the base label is shown.
 * periodRoundLabel("Sprint 3", 2, 2) -> "Sprint 3 · 2. değerlendirme"; periodRoundLabel("Sprint 3", 1, 1) -> "Sprint 3".
 */
export function periodRoundLabel(base: string, round: number, roundCount: number): string {
  if (roundCount <= 1) return base;
  return base ? `${base} · ${roundText(round)}` : roundText(round);
}

/** Key of the group that shares round numbers: one sprint, one squad, one period type. */
export function roundGroupKey(period: { sprintId: number | null; teamId: number | null; source?: string | null }): string {
  return `${period.sprintId ?? "-"}:${period.teamId ?? "-"}:${period.source ?? "system"}`;
}

/** How many evaluations each sprint + squad + type group has, keyed by roundGroupKey. */
export function countRounds<
  T extends { sprintId: number | null; teamId: number | null; source?: string | null },
>(periods: readonly T[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const period of periods) {
    const key = roundGroupKey(period);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Labels a whole list at once: each period gets the base label plus its round when its group has more than one.
 * Sprintless (imported) periods are never numbered.
 */
export function labelPeriodRounds<
  T extends { sprintId: number | null; teamId: number | null; source?: string | null; round?: number | null },
>(periods: readonly T[], baseLabel: (period: T) => string): Map<T, string> {
  const counts = countRounds(periods);
  const labels = new Map<T, string>();
  for (const period of periods) {
    const count = period.sprintId == null || period.teamId == null ? 1 : (counts.get(roundGroupKey(period)) ?? 1);
    labels.set(period, periodRoundLabel(baseLabel(period), periodRound(period), count));
  }
  return labels;
}
