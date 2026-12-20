// The period calendar on the overview page (Efe rev42): the stages of a period
// (inventory, iterations, showcase, evaluations…) as a strip, with the current
// one marked. Read from `deg360.period_milestones`, which exists only in the
// local database for now: it is not in the shared database nor in
// `src/types/database.ts` (never edited by hand), so the rows are checked with
// the local schema below. Without the table there are no stages and no card.
// Pure: no React or database imports.
import { z } from "zod";

import { toIstanbulDateTimeLocal } from "@/features/period/date-time";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** Rows of `select title, subtitle, starts_on, ends_on, sort_order` on `deg360.period_milestones`. */
export const periodMilestoneRowsSchema = z.array(
  z.object({
    title: z.string().trim().min(1),
    subtitle: z.string().nullable().optional(),
    starts_on: z.string().regex(DATE_ONLY).nullable().optional(),
    ends_on: z.string().regex(DATE_ONLY).nullable().optional(),
    sort_order: z.number().nullable().optional(),
  }),
);

export type PeriodMilestone = {
  title: string;
  subtitle: string | null;
  /** "YYYY-MM-DD", a calendar day in Turkey. */
  startsOn: string | null;
  endsOn: string | null;
  /** `sort_order` of the row; orders stages merged from several evaluations. */
  sortOrder?: number | null;
  /**
   * Efe (21 Ara): with several evaluations in the program period, the teams a stage
   * belongs to when not all of them have it ("Marketplace, Program İzleme"); else null.
   */
  scopeLabel?: string | null;
};

export type MilestoneState = "past" | "current" | "future";

export type TimelineStep = PeriodMilestone & {
  /** The subtitle when there is one ("Program başı"), else "19 Ara", "3–18 Ara", "25 Kas – 3 Ara". */
  dateLabel: string | null;
  state: MilestoneState;
};

/** Stages in `sort_order` (then as read). Malformed data gives no stages, so no card. */
export function toPeriodMilestones(data: unknown): PeriodMilestone[] {
  const parsed = periodMilestoneRowsSchema.safeParse(data ?? []);
  if (!parsed.success) return [];
  return parsed.data
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        (a.row.sort_order ?? Number.MAX_SAFE_INTEGER) - (b.row.sort_order ?? Number.MAX_SAFE_INTEGER) ||
        a.index - b.index,
    )
    .map(({ row }) => ({
      title: row.title,
      subtitle: row.subtitle?.trim() || null,
      startsOn: row.starts_on ?? null,
      endsOn: row.ends_on ?? null,
      sortOrder: row.sort_order ?? null,
    }));
}

/** The stages of one evaluation and the label of whom it is for (its team). */
export type MilestoneGroup = { label: string; milestones: readonly PeriodMilestone[] };

function milestoneKey(milestone: PeriodMilestone): string {
  return [milestone.title, milestone.subtitle ?? "", milestone.startsOn ?? "", milestone.endsOn ?? ""].join("\u0000");
}

/**
 * Efe (21 Ara): one calendar for all evaluations of a program period. Identical
 * stages (title, subtitle and dates) become one; a stage only some evaluations
 * have keeps the labels of those (scopeLabel). Order: sort_order, then start
 * date, then first seen. Groups without stages are ignored.
 */
export function mergeMilestoneGroups(groups: readonly MilestoneGroup[]): PeriodMilestone[] {
  const withStages = groups.filter((group) => group.milestones.length > 0);
  const merged = new Map<string, { milestone: PeriodMilestone; labels: string[]; seen: number }>();
  for (const group of withStages) {
    for (const milestone of group.milestones) {
      const key = milestoneKey(milestone);
      const entry = merged.get(key);
      if (entry) {
        if (!entry.labels.includes(group.label)) entry.labels.push(group.label);
      } else {
        merged.set(key, { milestone, labels: [group.label], seen: merged.size });
      }
    }
  }
  const total = new Set(withStages.map((group) => group.label)).size;
  return [...merged.values()]
    .sort(
      (a, b) =>
        (a.milestone.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.milestone.sortOrder ?? Number.MAX_SAFE_INTEGER) ||
        (a.milestone.startsOn ?? "").localeCompare(b.milestone.startsOn ?? "") ||
        a.seen - b.seen,
    )
    .map(({ milestone, labels }) => ({
      ...milestone,
      scopeLabel: labels.length < total ? [...labels].sort((x, y) => x.localeCompare(y, "tr")).join(", ") : null,
    }));
}

/** Today's calendar day in Turkey, "YYYY-MM-DD". */
export function istanbulToday(now: Date): string {
  return toIstanbulDateTimeLocal(now).slice(0, 10);
}

function dayMonth(value: string): { day: number; month: string; year: string } {
  const [year, month, day] = value.split("-");
  return { day: Number(day), month: MONTHS[Number(month) - 1] ?? "", year: year ?? "" };
}

/**
 * The line under a stage: its subtitle when it has one (the dates still count for
 * "now"), else "19 Ara" for one day (no ends_on), "3–18 Ara" in one month,
 * "25 Kas – 3 Ara" across months; the year only across years.
 */
export function milestoneDateLabel(milestone: PeriodMilestone): string | null {
  if (milestone.subtitle) return milestone.subtitle;
  const start = milestone.startsOn ?? milestone.endsOn;
  const end = milestone.endsOn ?? milestone.startsOn;
  if (!start || !end) return null;

  const from = dayMonth(start);
  const to = dayMonth(end);
  if (start === end) return `${from.day} ${from.month}`;
  if (from.year !== to.year) return `${from.day} ${from.month} ${from.year} – ${to.day} ${to.month} ${to.year}`;
  if (from.month === to.month) return `${from.day}–${to.day} ${to.month}`;
  return `${from.day} ${from.month} – ${to.day} ${to.month}`;
}

/**
 * Index of the stage today (Turkey) falls in; when several match, the last of
 * them in order. -1 when today is in none (or no stage has a date).
 */
export function currentMilestoneIndex(milestones: readonly PeriodMilestone[], today: string): number {
  let current = -1;
  milestones.forEach((milestone, index) => {
    const start = milestone.startsOn ?? milestone.endsOn;
    const end = milestone.endsOn ?? milestone.startsOn;
    if (start && end && start <= today && today <= end) current = index;
  });
  return current;
}

/**
 * Each stage with its date label and state. With a current stage, the ones
 * before it are past and the ones after future. Without one, a stage is past
 * when it (or a later dated stage) has ended before today.
 */
export function buildTimeline(milestones: readonly PeriodMilestone[], today: string): TimelineStep[] {
  const current = currentMilestoneIndex(milestones, today);
  const lastEnded = milestones.reduce((last, milestone, index) => {
    const end = milestone.endsOn ?? milestone.startsOn;
    return end && end < today ? index : last;
  }, -1);

  return milestones.map((milestone, index) => {
    let state: MilestoneState;
    if (current !== -1) state = index < current ? "past" : index === current ? "current" : "future";
    else state = index <= lastEnded ? "past" : "future";
    return { ...milestone, dateLabel: milestoneDateLabel(milestone), state };
  });
}
