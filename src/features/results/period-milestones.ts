// The period calendar on the overview page (Efe rev42): the stages of a period
// (inventory, iterations, showcase, evaluations…) as a strip, with the current
// one marked. Since Efe (21 Ara) the stages are computed from the real records
// (iteration-calendar.ts); the local-only `deg360.period_milestones` rows are no
// longer read, so their reader was removed (inceleme K-7).
// Pure: no React or database imports.
import { toIstanbulDateTimeLocal } from "@/features/period/date-time";

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export type PeriodMilestone = {
  title: string;
  subtitle: string | null;
  /** "YYYY-MM-DD", a calendar day in Turkey. */
  startsOn: string | null;
  endsOn: string | null;
  /** Position in the strip (the computed stage order). */
  sortOrder?: number | null;
};

export type MilestoneState = "past" | "current" | "future";

export type TimelineStep = PeriodMilestone & {
  /** The subtitle when there is one ("Program başı"), else "19 Ara", "3–18 Ara", "25 Kas – 3 Ara". */
  dateLabel: string | null;
  state: MilestoneState;
};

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
 * Each stage with its date label and state, from its own dates and today (Turkey):
 * past when it ended before today, current while today is in it, future when it
 * starts after today. Stages can overlap (sprints run inside the evaluation window),
 * so more than one can be current; a stage is never past while its end is ahead.
 */
export function buildTimeline(milestones: readonly PeriodMilestone[], today: string): TimelineStep[] {
  return milestones.map((milestone) => {
    const start = milestone.startsOn ?? milestone.endsOn;
    const end = milestone.endsOn ?? milestone.startsOn;
    let state: MilestoneState = "future";
    if (end !== null && end < today) state = "past";
    else if (start !== null && start <= today) state = "current";
    return { ...milestone, dateLabel: milestoneDateLabel(milestone), state };
  });
}
