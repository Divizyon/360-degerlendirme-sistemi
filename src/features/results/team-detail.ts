// Team detail page (Efe rev35; under Değerlendirme takibi since 21 Ara): one team of the selected period.
// Pure functions over the data the overview already loads (completion.ts); no new queries.

import type { RaterType } from "@/lib/rater-types";

import {
  countTeamParticipants,
  teamFilterKey,
  type OverallCompletionData,
  type ParticipantTeamGroup,
  type RaterTypeCompletion,
  type SelectablePeriod,
  type TeamCompletionSummary,
} from "./completion";
import { sumCompletionByRaterType } from "./completion-overview";

export const TEAM_DETAIL_TABS = [
  "degerlendirmeler",
  "atamalar",
  "sure",
] as const;

export type TeamDetailTab = (typeof TEAM_DETAIL_TABS)[number];

export const TEAM_DETAIL_TAB_LABELS: Record<TeamDetailTab, string> = {
  degerlendirmeler: "Değerlendirmeler",
  atamalar: "Atamalar",
  sure: "Süre ve kurallar",
};

/** `?sekme=` value; anything unknown opens the first tab. */
export function parseTeamDetailTab(value: unknown): TeamDetailTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return TEAM_DETAIL_TABS.find((tab) => tab === raw) ?? "degerlendirmeler";
}

/** Who evaluates whom, in plain words, under each relation name. */
export const RATER_TYPE_DESCRIPTIONS: Record<RaterType, string> = {
  self: "Katılımcı → kendisi",
  teammate: "Katılımcı → ekip arkadaşı",
  mentor: "Mentor → katılımcı",
  member_to_mentor: "Katılımcı → mentor",
  program_team: "Program ekibi → katılımcı",
  member_to_program_team: "Katılımcı → program ekibi",
};

export type TeamDetail = {
  /** With a sprint chosen: its name, dates and status under the program period's id. */
  period: SelectablePeriod;
  sprintId: string | null;
  teamKey: string;
  team: TeamCompletionSummary;
  /** People of the team with their tasks; empty when nobody in the team has a task with a rater. */
  group: ParticipantTeamGroup | null;
  participantCount: number;
  /** Completed / assigned per relation for this team, in RATER_TYPES order. */
  byRaterType: RaterTypeCompletion[];
  /**
   * "Atamalar" tab link: the period's assignments page; 049: for a program period
   * (several evaluations) the evaluation list of that program period.
   */
  assignmentsLink: { href: string; label: string };
};

/** The team behind `teamKey` (`teamFilterKey`) in the selected period; null when it is not there. */
export function findTeamDetail(data: OverallCompletionData, teamKey: string): TeamDetail | null {
  if (!data.selectedPeriod) return null;
  const sprint = data.selectedSprint ?? null;
  const period = sprint
    ? { ...sprint, id: data.selectedPeriod.id, title: `${data.selectedPeriod.title} · ${sprint.title}` }
    : data.selectedPeriod;
  const team = data.teamCompletions.find((item) => teamFilterKey(item.teamId) === teamKey);
  if (!team) return null;
  const group = data.participantsByTeam.find((item) => teamFilterKey(item.teamId) === teamKey) ?? null;
  return {
    period,
    sprintId: sprint?.id ?? null,
    teamKey,
    team,
    group,
    participantCount: group ? countTeamParticipants(group) : 0,
    byRaterType: group ? sumCompletionByRaterType([group]) : [],
    assignmentsLink: data.scope
      ? { href: `/donemler?donem=${data.scope.iterationId}`, label: "Program döneminin değerlendirmeleri" }
      : { href: `/donemler/${encodeURIComponent(period.id)}/atamalar`, label: "Dönemin atamaları" },
  };
}

/**
 * Address of a team's detail page, keeping the selected period. One page (Efe, 21 Ara): the
 * Genel bakış team cards and the Değerlendirme takibi team rows both open it.
 */
export function teamDetailPath(teamKey: string, periodId: string, tab?: TeamDetailTab, sprintId?: string | null): string {
  const params = new URLSearchParams({ donem: periodId });
  if (sprintId) params.set("sprint", sprintId);
  if (tab && tab !== "degerlendirmeler") params.set("sekme", tab);
  return `/ilerleme/ekip/${encodeURIComponent(teamKey)}?${params.toString()}`;
}

/** The detail page's back link: Değerlendirme takibi, same period and sprint. */
export function teamDetailBackLink(periodId: string, sprintId?: string | null): { href: string; label: string } {
  const sprint = sprintId ? `&sprint=${encodeURIComponent(sprintId)}` : "";
  return { href: `/ilerleme?donem=${encodeURIComponent(periodId)}${sprint}`, label: "Değerlendirme takibi" };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Length of the period in whole days, rounded up; null without a valid end. */
export function periodLengthDays(startsAt: string, endsAt: string | undefined): number | null {
  if (!endsAt) return null;
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.ceil((end - start) / DAY_MS);
}

export type PeriodTimeline = {
  state: "upcoming" | "open" | "overdue" | "closed";
  totalDays: number;
  /** Total less the days left, so the two always add up. */
  passedDays: number;
  leftDays: number;
  /** Passed share, 0–100. */
  percent: number;
  /** Days until the start; 0 once it has started. */
  startsInDays: number;
  /** Open and at most ENDING_SOON_DAYS left. */
  endingSoon: boolean;
};

export const ENDING_SOON_DAYS = 3;

/**
 * Where `today` (Turkey day, YYYY-MM-DD, from the server) falls in the period. Days left are counted
 * by calendar day, like the countdown on Genel bakış. Null without valid dates or without today.
 */
export function periodTimeline(
  period: Pick<SelectablePeriod, "status" | "startsAt" | "endsAt">,
  today: string | null,
): PeriodTimeline | null {
  const totalDays = periodLengthDays(period.startsAt, period.endsAt);
  const todayDay = today === null ? null : turkeyDay(`${today}T00:00:00+03:00`);
  const startDay = turkeyDay(period.startsAt);
  const endDay = period.endsAt ? turkeyDay(period.endsAt) : null;
  if (!totalDays || todayDay === null || startDay === null || endDay === null) return null;

  const startsInDays = Math.max(0, startDay - todayDay);
  const leftDays = Math.min(totalDays, Math.max(0, endDay - todayDay));
  const passedDays = totalDays - leftDays;
  const state =
    period.status !== "active" ? "closed" : startsInDays > 0 ? "upcoming" : todayDay > endDay ? "overdue" : "open";
  return {
    state,
    totalDays,
    passedDays,
    leftDays,
    percent: Math.round((passedDays / totalDays) * 100),
    startsInDays,
    endingSoon: state === "open" && leftDays <= ENDING_SOON_DAYS,
  };
}

/** Turkey calendar day number (fixed UTC+3); null for an invalid date. */
function turkeyDay(value: string): number | null {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : Math.floor((ms + 3 * 60 * 60 * 1000) / DAY_MS);
}
