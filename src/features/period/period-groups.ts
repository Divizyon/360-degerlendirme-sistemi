// Pure helpers of the period list's card view (026): the sprint shown (the one
// covering today), one card per squad (team) period of it, evaluation type
// rows, and the inventories without a sprint (024).

import { toIstanbulDateTimeLocal } from "./date-time";
import { EVALUATION_TYPES, type EvaluationTypeRowData } from "./evaluation-types";
import {
  MISSING_NAME,
  type IterationSprint,
  type PeriodListItem,
  type PeriodParticipation,
} from "./load-period-list";
import { countRounds, periodRound, periodRoundLabel, roundGroupKey } from "./period-round-label";
import type { PeriodListStatus } from "./period-status";
import { isInventorySource, PERIOD_SOURCE_LABELS } from "./schemas";

const TURKISH_SHORT_MONTHS = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
] as const;

function formatShortMonthDayRange(
  startYmd: string,
  endYmd: string,
): string {
  const startDay = Number(startYmd.slice(8, 10));
  const startMonth = TURKISH_SHORT_MONTHS[Number(startYmd.slice(5, 7)) - 1] ?? "";
  const endDay = Number(endYmd.slice(8, 10));
  const endMonth = TURKISH_SHORT_MONTHS[Number(endYmd.slice(5, 7)) - 1] ?? "";

  if (startYmd === endYmd) {
    return `${startDay} ${startMonth}`;
  }
  if (startYmd.slice(0, 7) === endYmd.slice(0, 7)) {
    return `${startDay}–${endDay} ${startMonth}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth}`;
}

/**
 * Short Turkish date range in Turkey time (UTC+3):
 * `"21–23 Ara"` within the same month, `"29 Ara – 2 Oca"` across months.
 */
export function formatShortTurkishDateRange(startsAt: string, endsAt: string): string {
  const startDate = new Date(startsAt);
  const endDate = new Date(endsAt);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return "";
  }
  const startYmd = toIstanbulDateTimeLocal(startDate).slice(0, 10);
  const endYmd = toIstanbulDateTimeLocal(endDate).slice(0, 10);
  return formatShortMonthDayRange(startYmd, endYmd);
}

function parseTimestamp(value: string): number {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

type Counts = { assigned: number; completed: number };
const NO_COUNTS: Counts = { assigned: 0, completed: 0 };

function percentOf(completed: number, assigned: number): number {
  return assigned === 0 ? 0 : Math.round((completed / assigned) * 100);
}

/**
 * The card's type rows: the rows of evaluation-types.ts (prototype order and
 * wording, no "Program ekibi"), each with the tasks of its rater_types; types
 * without tasks get no row.
 */
function buildCardRows(totals: Partial<Record<string, Counts>>): EvaluationTypeRowData[] {
  return EVALUATION_TYPES.flatMap((type): EvaluationTypeRowData[] => {
    let assigned = 0;
    let completed = 0;
    for (const raterType of type.raterTypes) {
      const counts = totals[raterType] ?? NO_COUNTS;
      assigned += counts.assigned;
      completed += counts.completed;
    }
    if (assigned === 0) return [];
    return [
      {
        key: type.key,
        label: type.label,
        description: type.description,
        assigned,
        completed,
        percent: percentOf(completed, assigned),
      },
    ];
  });
}

type ParticipationTotals = {
  assigned: number;
  completed: number;
  participantCount: number | null;
  totalsByRaterType: Partial<Record<string, Counts>>;
};

function sumParticipation(
  periods: readonly Pick<PeriodListItem, "id">[],
  participation: Record<string, PeriodParticipation>,
): ParticipationTotals {
  let assigned = 0;
  let completed = 0;
  let hasParticipantList = false;
  const participantIds = new Set<string>();
  const totalsByRaterType: Partial<Record<string, Counts>> = {};

  for (const period of periods) {
    const entry = participation[period.id];
    if (!entry) continue;
    assigned += entry.assigned;
    completed += entry.completed;

    if (entry.participantIds) {
      hasParticipantList = true;
      for (const id of entry.participantIds) participantIds.add(id);
    }

    for (const [raterType, counts] of Object.entries(entry.byRaterType ?? {})) {
      if (!counts) continue;
      const current = (totalsByRaterType[raterType] ??= { assigned: 0, completed: 0 });
      current.assigned += counts.assigned;
      current.completed += counts.completed;
    }
  }

  const participantCount = assigned === 0 ? 0 : hasParticipantList ? participantIds.size : null;
  return { assigned, completed, participantCount, totalsByRaterType };
}

export type SquadCardSummary = {
  assigned: number;
  completed: number;
  /** Distinct participants; null when the ids were not loaded. */
  participantCount: number | null;
  rows: EvaluationTypeRowData[];
};

/**
 * Totals (every task, "Program ekibi" too) and the type rows of a set of
 * periods; null when participation was not loaded.
 */
export function summarizeSquadCard(
  periods: readonly Pick<PeriodListItem, "id">[],
  participation: Record<string, PeriodParticipation> | undefined,
): SquadCardSummary | null {
  if (!participation) return null;
  const { assigned, completed, participantCount, totalsByRaterType } = sumParticipation(periods, participation);
  return { assigned, completed, participantCount, rows: buildCardRows(totalsByRaterType) };
}

/**
 * A period with no sprint (an inventory or a peer import): shown under "Sprintten bağımsız
 * değerlendirmeler", never as a sprint card. Peer imports are included so they can be opened
 * from the list (PR #209 review 4). A system period always has a sprint.
 */
export function isStandalonePeriod(period: Pick<PeriodListItem, "sprintId" | "source">): boolean {
  return period.sprintId === null && period.source !== "system";
}

export type StandalonePeriodRow = {
  id: string;
  /** The period's title; the source label when it has none. */
  title: string;
  source: PeriodListItem["source"];
  status: PeriodListStatus;
  /** Short Turkish date range, e.g. "1–14 Eyl". */
  dateRange: string;
  /** Null when the period has no assignments (or participation was not loaded). */
  progress: { completed: number; assigned: number; percent: number } | null;
};

/**
 * "Sprintten bağımsız değerlendirmeler" (024): periods of the selected iteration that
 * belong to no sprint (inventories and peer imports; PR #209 review 4). Oldest start first (so "dönem başı" comes before "dönem sonu"),
 * then by title.
 */
export function selectStandalonePeriods(
  periods: readonly Pick<
    PeriodListItem,
    "id" | "sprintId" | "sprintName" | "source" | "status" | "startsAt" | "endsAt"
  >[],
  participation: Record<string, PeriodParticipation> | undefined,
): StandalonePeriodRow[] {
  return periods
    .filter(isStandalonePeriod)
    .map((period) => {
      // Without a sprint, the list's "sprint name" column holds the period's title.
      const title = period.sprintName === MISSING_NAME ? PERIOD_SOURCE_LABELS[period.source] : period.sprintName;
      const counts = participation?.[period.id];
      return {
        period,
        row: {
          id: period.id,
          title,
          source: period.source,
          status: period.status,
          dateRange: formatShortTurkishDateRange(period.startsAt, period.endsAt),
          progress:
            counts && counts.assigned > 0
              ? {
                  completed: counts.completed,
                  assigned: counts.assigned,
                  percent: percentOf(counts.completed, counts.assigned),
                }
              : null,
        },
      };
    })
    .sort(
      (a, b) =>
        parseTimestamp(a.period.startsAt) - parseTimestamp(b.period.startsAt) ||
        a.row.title.localeCompare(b.row.title, "tr"),
    )
    .map(({ row }) => row);
}

/** Turkey calendar day ("YYYY-MM-DD") of a moment. */
function istanbulDayOf(now: Date): string {
  return toIstanbulDateTimeLocal(now).slice(0, 10);
}

/**
 * The sprint the cards show: the requested one when it belongs to the
 * iteration; otherwise the one covering today (Turkey time); otherwise the
 * most recently started; null when the iteration has no sprints.
 */
export function pickSelectedSprint(
  sprints: readonly Pick<IterationSprint, "id" | "startsOn" | "endsOn">[],
  requestedId: number | undefined,
  now: Date,
): number | null {
  if (sprints.length === 0) return null;
  if (requestedId !== undefined && sprints.some((sprint) => sprint.id === requestedId)) {
    return requestedId;
  }
  const today = istanbulDayOf(now);
  const covering = sprints.find(
    (sprint) => sprint.startsOn !== null && sprint.endsOn !== null && sprint.startsOn <= today && today <= sprint.endsOn,
  );
  if (covering) return covering.id;
  const started = sprints.filter((sprint) => sprint.startsOn !== null && sprint.startsOn <= today);
  const pool = started.length > 0 ? started : sprints;
  // Latest start wins; sprints without a start date only when nothing else is left.
  return [...pool].sort((a, b) => (b.startsOn ?? "").localeCompare(a.startsOn ?? "") || b.id - a.id)[0].id;
}

/**
 * Card code of a squad, as on the prototype: "SPR-01" .. "SPR-04". Squads 1-4
 * (ortak.squads) are the four squads in order, so the code is the squad id;
 * ortak.squads has no display code yet. Shared with the period page.
 */
export function squadCode(teamId: number | null): string | null {
  return teamId === null ? null : `SPR-${String(teamId).padStart(2, "0")}`;
}

export type SquadCard = {
  periodId: string;
  teamId: number | null;
  /** "SPR-01" .. "SPR-04"; null for a period without a squad. */
  code: string | null;
  /**
   * "Squad A"; "Squad A · 2. değerlendirme" when the squad has more than one evaluation in the sprint;
   * an inventory: "Başlangıç envanteri · Squad A".
   */
  name: string;
  /** Baseline or end inventory tied to this sprint; the sprint page lists these apart. */
  isInventory: boolean;
  status: PeriodListStatus;
  dateRange: string;
  /** Null when participation was not loaded. */
  summary: SquadCardSummary | null;
};

/**
 * One card per squad period of the selected sprint (squads without a period
 * have no card), ordered by squad id, then name, then evaluation number. A squad
 * with more than one evaluation gets one card per evaluation, "Squad A · 2.
 * değerlendirme" (Efe, 21 Ara). Inventories without a sprint never reach here.
 */
export function buildSquadCards(
  periods: readonly Pick<
    PeriodListItem,
    "id" | "sprintId" | "teamId" | "teamName" | "source" | "status" | "startsAt" | "endsAt" | "round"
  >[],
  sprintId: number | null,
  participation: Record<string, PeriodParticipation> | undefined,
): SquadCard[] {
  if (sprintId === null) return [];
  const inSprint = periods.filter((period) => period.sprintId === sprintId);
  const rounds = countRounds(inSprint);
  return inSprint
    .sort(
      (a, b) =>
        (a.teamId ?? Number.MAX_SAFE_INTEGER) - (b.teamId ?? Number.MAX_SAFE_INTEGER) ||
        a.teamName.localeCompare(b.teamName, "tr") ||
        periodRound(a) - periodRound(b) ||
        a.id.localeCompare(b.id),
    )
    .map((period) => ({
      periodId: period.id,
      teamId: period.teamId,
      code: squadCode(period.teamId),
      name: isInventorySource(period.source)
        ? [PERIOD_SOURCE_LABELS[period.source], period.teamName === MISSING_NAME ? null : period.teamName]
            .filter((part): part is string => part !== null)
            .join(" · ")
        : periodRoundLabel(
            period.teamName === MISSING_NAME ? PERIOD_SOURCE_LABELS[period.source] : period.teamName,
            periodRound(period),
            period.teamId === null ? 1 : (rounds.get(roundGroupKey(period)) ?? 1),
          ),
      isInventory: isInventorySource(period.source),
      status: period.status,
      dateRange: formatShortTurkishDateRange(period.startsAt, period.endsAt),
      summary: summarizeSquadCard([period], participation),
    }));
}
