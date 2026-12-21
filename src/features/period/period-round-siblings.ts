// Telling apart several evaluations of one sprint and squad on screens that show
// one period at a time or a short list (notifications, mentor team results, my
// feedback). The label comes from period-round-label.ts; this file only reads the
// sibling periods the user can see and counts them.
import { z } from "zod";

import { countRounds, periodRoundLabel, readRound, roundGroupKey } from "./period-round-label";

export type RoundSibling = {
  id: string;
  sprintId: number | null;
  teamId: number | null;
  source: string;
  round: number;
};

const siblingRowSchema = z.object({
  id: z.string(),
  sprint_id: z.number().nullable(),
  team_id: z.number().nullable(),
  source: z.string(),
});

/** Rows of deg360.periods (id, sprint_id, team_id, source, round); round may be missing from the types. */
export function parseRoundSiblings(raw: unknown): RoundSibling[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row) => {
    const parsed = siblingRowSchema.safeParse(row);
    if (!parsed.success) return [];
    const { id, sprint_id, team_id, source } = parsed.data;
    return [{ id, sprintId: sprint_id, teamId: team_id, source, round: readRound(row) }];
  });
}

/**
 * The base label with "· 2. değerlendirme" when the period's sprint and squad has more
 * than one evaluation among the visible siblings; the base label alone otherwise.
 */
export function withRound(base: string, periodId: string, siblings: readonly RoundSibling[]): string {
  const period = siblings.find((item) => item.id === periodId);
  if (!period || period.sprintId === null || period.teamId === null) return base;
  const count = countRounds(siblings).get(roundGroupKey(period)) ?? 1;
  return periodRoundLabel(base, period.round, count);
}
