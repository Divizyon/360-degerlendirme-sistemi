// Geri bildirimler: Dönem → Sprint → Ekip choice over the evaluations a tab can show. Pure: no Supabase.
// An option names one evaluation (one team in one sprint); `allTeams` opens its whole sprint ("Tüm ekipler").
import { periodRoundLabel } from "@/features/period/period-round-label";

import { ALL_TEAMS_VALUE } from "./given-feedback";

export type FeedbackScopePeriod = {
  id: string;
  iteration: { id: number; name: string; startsOn: string } | null;
  sprint: { id: number; name: string; startsOn: string } | null;
  team: { id: number; name: string } | null;
  round: number;
};

export type FeedbackScopeOption = { id: string; label: string; description?: string | null; periodId: string; allTeams: boolean };
export type FeedbackScopeSelect = { options: FeedbackScopeOption[]; selectedId: string };
export const ALL_TEAMS_LABEL = "Tüm ekipler";

export type FeedbackScope = {
  /** Evaluations of the shown sprint, for "Tüm ekipler". */
  sprintPeriodIds: string[];
  iteration: FeedbackScopeSelect;
  sprint: FeedbackScopeSelect;
  team: FeedbackScopeSelect;
};

const DATE_FORMAT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });

function dateLabel(day: string | undefined): string | null {
  const date = new Date(`${day}T00:00:00Z`);
  return day && !Number.isNaN(date.getTime()) ? DATE_FORMAT.format(date) : null;
}

const iterationKey = (period: FeedbackScopePeriod) => String(period.iteration?.id ?? "none");
const sprintKey = (period: FeedbackScopePeriod) => String(period.sprint?.id ?? "none");
const teamKey = (period: FeedbackScopePeriod) => String(period.team?.id ?? "none");

/** Newest period and sprint first, teams by name. */
function byScope(a: FeedbackScopePeriod, b: FeedbackScopePeriod): number {
  return (
    (b.iteration?.startsOn ?? "").localeCompare(a.iteration?.startsOn ?? "") ||
    iterationKey(b).localeCompare(iterationKey(a)) ||
    (b.sprint?.startsOn ?? "").localeCompare(a.sprint?.startsOn ?? "") ||
    sprintKey(b).localeCompare(sprintKey(a)) ||
    (a.team?.name ?? "").localeCompare(b.team?.name ?? "", "tr") ||
    a.round - b.round
  );
}

/** First evaluation per key; a period or sprint option keeps the chosen team when it is there too. */
function groupOptions(
  periods: readonly FeedbackScopePeriod[],
  keyOf: (period: FeedbackScopePeriod) => string,
  selected: FeedbackScopePeriod,
  allTeams: boolean,
  describe: (period: FeedbackScopePeriod) => Pick<FeedbackScopeOption, "label" | "description">,
): FeedbackScopeOption[] {
  return [...new Set(periods.map(keyOf))].flatMap((key) => {
    const own = periods.filter((period) => keyOf(period) === key);
    const newestSprint = own.filter((period) => sprintKey(period) === sprintKey(own[0]));
    const target =
      key === keyOf(selected) ? selected : (newestSprint.find((p) => teamKey(p) === teamKey(selected)) ?? own[0]);
    // Without the chosen team there: the whole sprint.
    return [
      {
        id: key,
        ...describe(own[0]),
        periodId: target.id,
        allTeams: allTeams || teamKey(target) !== teamKey(selected),
      },
    ];
  });
}

/** null when the selected evaluation is not in the list. */
export function buildFeedbackScope(
  periods: readonly FeedbackScopePeriod[],
  selectedId: string,
  allTeams = false,
): FeedbackScope | null {
  const sorted = [...periods].sort(byScope);
  const selected = sorted.find((period) => period.id === selectedId);
  if (!selected) return null;

  const inIteration = sorted.filter((period) => iterationKey(period) === iterationKey(selected));
  const inSprint = inIteration.filter((period) => sprintKey(period) === sprintKey(selected));
  return {
    sprintPeriodIds: inSprint.map((period) => period.id),
    iteration: {
      selectedId: iterationKey(selected),
      options: groupOptions(sorted, iterationKey, selected, allTeams, (p) => ({ label: p.iteration?.name ?? "Dönemsiz" })),
    },
    sprint: {
      selectedId: sprintKey(selected),
      options: groupOptions(inIteration, sprintKey, selected, allTeams, (p) => ({
        label: p.sprint?.name ?? "Sprintten bağımsız",
        description: dateLabel(p.sprint?.startsOn),
      })),
    },
    team: {
      selectedId: allTeams ? ALL_TEAMS_VALUE : selected.id,
      options: [
        { id: ALL_TEAMS_VALUE, label: ALL_TEAMS_LABEL, periodId: selected.id, allTeams: true },
        ...inSprint.map((period) => ({
        id: period.id,
        label: periodRoundLabel(
          period.team?.name ?? "Ekipsiz",
          period.round,
          inSprint.filter((other) => teamKey(other) === teamKey(period)).length,
        ),
        periodId: period.id,
        allTeams: false,
      })),
      ],
    },
  };
}
