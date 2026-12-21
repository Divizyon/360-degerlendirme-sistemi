// Team detail page under "Genel bakış" (Efe rev35): one team of the selected period.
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
  period: SelectablePeriod;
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
  const period = data.selectedPeriod;
  if (!period) return null;
  const team = data.teamCompletions.find((item) => teamFilterKey(item.teamId) === teamKey);
  if (!team) return null;
  const group = data.participantsByTeam.find((item) => teamFilterKey(item.teamId) === teamKey) ?? null;
  return {
    period,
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
 * Where the team detail page is opened from: the Genel bakış team cards (/genel-bakis/<ekip>)
 * or the Değerlendirme takibi team rows (/ilerleme/ekip/<ekip>, Efe 21 Ara). Same content.
 */
export type TeamDetailSection = "genel-bakis" | "ilerleme";

const TEAM_DETAIL_SECTIONS: Record<TeamDetailSection, { teamBase: string; back: string; backLabel: string }> = {
  "genel-bakis": { teamBase: "/genel-bakis", back: "/genel-bakis", backLabel: "Genel bakış" },
  ilerleme: { teamBase: "/ilerleme/ekip", back: "/ilerleme", backLabel: "Değerlendirme takibi" },
};

/** Address of a team's detail page, keeping the selected period. */
export function teamDetailPath(
  teamKey: string,
  periodId: string,
  tab?: TeamDetailTab,
  section: TeamDetailSection = "genel-bakis",
): string {
  const params = new URLSearchParams({ donem: periodId });
  if (tab && tab !== "degerlendirmeler") params.set("sekme", tab);
  return `${TEAM_DETAIL_SECTIONS[section].teamBase}/${encodeURIComponent(teamKey)}?${params.toString()}`;
}

/** The detail page's back link: the page the team was opened from, same period. */
export function teamDetailBackLink(
  periodId: string,
  section: TeamDetailSection = "genel-bakis",
): { href: string; label: string } {
  const { back, backLabel } = TEAM_DETAIL_SECTIONS[section];
  return { href: `${back}?donem=${encodeURIComponent(periodId)}`, label: backLabel };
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
