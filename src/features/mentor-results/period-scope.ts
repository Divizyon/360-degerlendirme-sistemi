// The iteration and team the mentor's "Sonuçlarım" is looking at (Efe, 23 Ara). Pure. Both follow from the chosen
// period (?donem=), so there is one address parameter: choosing an iteration or a team opens its newest period.
// A mentor of two teams has the same sprint twice; their scores are never joined into one line.

export type ScopePeriod = { id: string; label: string; iterationId: number | null; teamId: number | null };
export type ScopeOption = { key: string; label: string; periodId: string };
export type PeriodScope = {
  /** Newest first. */
  iterations: ScopeOption[];
  iterationKey: string;
  /** Teams with a period in the chosen iteration, by name. */
  teams: ScopeOption[];
  teamKey: string;
  /** Periods of the chosen iteration and team, in the given order. */
  periods: { id: string; label: string }[];
};

const keyOf = (id: number | null) => String(id ?? "none");

/** "Program İzleme · Sprint 1 ara değerlendirme" → team and the rest; a title that starts with its sprint has no team. */
export function splitTeam(title: string): { team: string | null; rest: string } {
  const [first = "", ...rest] = title.split(/\s+·\s+/);
  return rest.length > 0 && !/\bsprint\b/i.test(first) ? { team: first.trim(), rest: rest.join(" · ") } : { team: null, rest: title };
}

/** `periods` newest first; `selected` is one of them. */
export function periodScope(
  periods: readonly ScopePeriod[],
  selected: ScopePeriod,
  iterationNames: ReadonlyMap<number, string>,
): PeriodScope {
  const inIteration = periods.filter((period) => period.iterationId === selected.iterationId);
  const iterations = [...Map.groupBy(periods, (period) => period.iterationId)].map(([id, own]) => ({
    key: keyOf(id),
    label: id === null ? "Diğer dönemler" : (iterationNames.get(id) ?? `İterasyon ${id}`),
    // The same team if it has a period there.
    periodId: (own.find((period) => period.teamId === selected.teamId) ?? own[0]!).id,
  }));
  const teams = [...Map.groupBy(inIteration, (period) => period.teamId)]
    .map(([id, own]) => ({
      key: keyOf(id),
      label: splitTeam(own[0]!.label).team ?? (id === null ? "Diğer dönemler" : `Ekip ${id}`),
      periodId: own[0]!.id,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "tr"));
  return {
    iterations,
    iterationKey: keyOf(selected.iterationId),
    teams,
    teamKey: keyOf(selected.teamId),
    periods: inIteration.filter((period) => period.teamId === selected.teamId).map(({ id, label }) => ({ id, label })),
  };
}
