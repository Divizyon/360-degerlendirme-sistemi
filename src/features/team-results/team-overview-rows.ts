// Sonuçlar özetinin ekip kartları (Tech Lead ve PO kararı, 23 Aralık): kart birimi "sprint + ekip". Saf kural;
// veriler load-team-results.ts'de okunur, ekran modeli team-summary.ts'de kurulur.
//
// Gösterilen dönemin (iterasyon) her sprinti bir gruptur, grubun içinde o sprintteki her ekip bir karttır. Aynı sprint
// ve ekibin birden çok yayımlanmış dönemi (tur) varsa kart puanı sprintScore ile (scored_count ağırlıklı) birleşir.
// Önceki dönemlerle karşılaştırma ve mini grafik ekibin tabanıyla yapılır (a/b/c kuralı, team-baseline.ts).
import { averageCompetencyScores } from "./competency-changes";
import { compareByStart } from "./overview-rows";
import { resolveTeamBaseline, type TeamBaseline } from "./team-baseline";
import { sprintScore, type PeriodTotal } from "./team-results-extras";

/** Kartın bir yetkinliği: gösterilen dönemdeki puan ve bir önceki dönemin tabanı (a/b/c). */
export type OverviewTeamCompetency = {
  competencyId: string;
  name: string;
  /** Gösterilen dönemdeki yetkinlik puanı (katılımcıların birleşik puanlarının ortalaması); yoksa null. */
  average: number | null;
  /** Bir önceki dönemin tabanı; önceki dönem ya da taban yoksa null. */
  baseline: TeamBaseline | null;
};

/** Gösterilen dönemde bir sprint + ekip kartının verisi. */
export type OverviewTeamRow = {
  /** Kart anahtarı: "<sprintId>-<teamId>". */
  key: string;
  sprintId: number;
  sprintName: string;
  /** ortak.squads.id */
  teamId: number;
  teamName: string;
  /** Kartın yayımlanmış sprint dönemleri (aynı sprint ve ekibin turları). */
  periodIds: string[];
  /** Kartın genel puanı (sprintScore); puan yoksa null. */
  average: number | null;
  /** Puanı hesaplanan katılımcı sayısı (period_results.scored_count toplamı). */
  people: number;
  /** Kartın farklı kişi sayısı ("N kişi"); kişi verisi yoksa null. */
  distinctPeople: number | null;
  /** Tamamlanan form. */
  submitted: number;
  /** Atanan form. */
  expected: number;
  /** Önceki dönemlerin tabanı, eskiden yeniye (`periods` sırasıyla, gösterilen dönem hariç). */
  history: { iterationId: number; baseline: TeamBaseline | null }[];
  /** Yetkinlikler, ada göre; yetkinlik puanı okunmadıysa boş. */
  competencies: OverviewTeamCompetency[];
};

export const teamCardKey = (sprintId: number, teamId: number) => `${sprintId}-${teamId}`;

type PeriodRef = { id: string; sprintId: number; teamId: number };
type ScoreRow = { periodId: string; participantId: string; score: number | null };
type CompetencyScoreRow = ScoreRow & { competencyId: string };

export function buildTeamOverviewRows(input: {
  /** Gösterilen dönem. */
  iterationId: number;
  /** Eskiden yeniye dönemler (ResultsOverviewData.periods); sonuncusu gösterilen dönem. */
  periods: readonly { iterationId: number }[];
  /** Sonucu yayımlanmış sprintler (bütün dönemler). */
  sprints: readonly { id: number; name: string; iterationId: number | null; startsOn: string }[];
  /** Ekip adları (ortak.squads); adı bulunamayan ekip "Ekip <id>" olur. */
  teamNames: ReadonlyMap<number, string>;
  /** Yayımlanmış, envanter olmayan, ekibi olan sprint dönemleri; BÜTÜN ekipler (b kuralı başka ekiplerin dönemine bakar). */
  allPeriods: readonly PeriodRef[];
  /** Ekip seçiliyse yalnız o ekibin kartları; null ya da yoksa bütün ekipler. */
  teamId?: number | null;
  /** Dönemlerin puan toplamı ve sayısı (period_results). */
  totals: readonly PeriodTotal[];
  /** Dönem başına atanan / tamamlanan form (deg360.get_team_participation). */
  forms?: readonly { periodId: string; assignedCount: number; completedCount: number }[];
  /** Kartların (dönem, kişi) satırları, birleşik yetkinlik satırlarından; "N kişi" için. */
  participants?: readonly { periodId: string; participantId: string }[];
  /** Kartların değerlendirilen kişileri (deg360.period_participants, removed_at boş). */
  members?: readonly { periodId: string; participantId: string }[];
  /** Önceki dönemlerde kişi genel puanları (participant_type_scores, evaluation_type boş). */
  memberScores?: readonly ScoreRow[];
  /** Birleşik yetkinlik puanları (participant_results; rater_type, rater_id boş): gösterilen ve bir önceki dönem. */
  competencyScores?: readonly CompetencyScoreRow[];
  /** Yetkinlik adları; adı bulunamayan yetkinlik "Adı bulunamayan yetkinlik" olur. */
  competencies?: readonly { id: string; name: string }[];
}): OverviewTeamRow[] {
  const iterationOfSprint = new Map(input.sprints.map((sprint) => [sprint.id, sprint.iterationId]));
  const iterationOf = (period: PeriodRef) => iterationOfSprint.get(period.sprintId) ?? null;
  const periodsIn = (iterationId: number) => input.allPeriods.filter((period) => iterationOf(period) === iterationId);
  const idsOf = (periods: readonly PeriodRef[]) => periods.map((period) => period.id);
  const teamName = (id: number) => input.teamNames.get(id) ?? `Ekip ${id}`;

  // Kartlar: gösterilen dönemin sprintleri başlangıca göre; sprintin içinde ekipler ada göre.
  const currentPeriods = periodsIn(input.iterationId).filter(
    (period) => input.teamId == null || period.teamId === input.teamId,
  );
  const sprints = input.sprints
    .filter((sprint) => sprint.iterationId === input.iterationId && currentPeriods.some((p) => p.sprintId === sprint.id))
    .toSorted(compareByStart);
  const cards = sprints.flatMap((sprint) =>
    [...new Set(currentPeriods.filter((p) => p.sprintId === sprint.id).map((p) => p.teamId))]
      .toSorted((a, b) => teamName(a).localeCompare(teamName(b), "tr") || a - b)
      .map((teamId) => ({
        sprint,
        teamId,
        periodIds: idsOf(currentPeriods.filter((p) => p.sprintId === sprint.id && p.teamId === teamId)),
      })),
  );

  const previousIterations = input.periods.slice(0, -1).map((period) => period.iterationId);
  const previousIterationId = previousIterations.at(-1) ?? null;
  const previousPeriods = new Map(previousIterations.map((id) => [id, periodsIn(id)]));
  const scoresIn = <T extends { periodId: string }>(rows: readonly T[], periods: readonly PeriodRef[]) => {
    const ids = new Set(idsOf(periods));
    return rows.filter((row) => ids.has(row.periodId));
  };
  /** Ekibin bir dönemdeki bütün yayımlanmış dönemleri (sprintlerinden bağımsız). */
  const teamPeriodsIn = (iterationId: number, teamId: number) =>
    (previousPeriods.get(iterationId) ?? []).filter((period) => period.teamId === teamId);

  const sumForms = (ids: readonly string[], pick: (row: { assignedCount: number; completedCount: number }) => number) => {
    const set = new Set(ids);
    return (input.forms ?? []).reduce(
      (total, row) => (set.has(row.periodId) && row.assignedCount > 0 ? total + pick(row) : total),
      0,
    );
  };
  const participantIds = (rows: readonly { periodId: string; participantId: string }[] | undefined, ids: readonly string[]) => {
    const set = new Set(ids);
    return new Set((rows ?? []).filter((row) => set.has(row.periodId)).map((row) => row.participantId));
  };

  const competencyNames = new Map((input.competencies ?? []).map((item) => [item.id, item.name]));
  const competencyName = (id: string) => competencyNames.get(id) ?? "Adı bulunamayan yetkinlik";

  return cards.map(({ sprint, teamId, periodIds }): OverviewTeamRow => {
    const score = sprintScore(periodIds, input.totals);
    // Değerlendirilen kişiler: dönem kapsamı (period_participants); okunamadıysa ya da boşsa sonucu olan kişiler.
    const scoped = participantIds(input.members, periodIds);
    const memberIds = scoped.size > 0 ? scoped : participantIds(input.participants, periodIds);

    const history = previousIterations.map((iterationId) => {
      const periods = previousPeriods.get(iterationId) ?? [];
      const teamPeriods = teamPeriodsIn(iterationId, teamId);
      const teamScore = teamPeriods.length === 0 ? null : sprintScore(idsOf(teamPeriods), input.totals).average;
      return {
        iterationId,
        baseline: resolveTeamBaseline({
          teamScore,
          memberIds,
          memberScores: scoresIn(input.memberScores ?? [], periods),
        }),
      };
    });

    let competencies: OverviewTeamCompetency[] = [];
    if (input.competencyScores !== undefined) {
      const rows = input.competencyScores;
      const current = averageCompetencyScores(periodIds, rows);
      const previousRows = previousIterationId === null ? [] : scoresIn(rows, previousPeriods.get(previousIterationId) ?? []);
      const teamPrevious =
        previousIterationId === null
          ? new Map<string, number | null>()
          : averageCompetencyScores(idsOf(teamPeriodsIn(previousIterationId, teamId)), rows);
      competencies = [...current.keys()]
        .map((competencyId): OverviewTeamCompetency => ({
          competencyId,
          name: competencyName(competencyId),
          average: current.get(competencyId) ?? null,
          baseline:
            previousIterationId === null
              ? null
              : resolveTeamBaseline({
                  teamScore: teamPrevious.get(competencyId),
                  memberIds,
                  memberScores: previousRows.filter((row) => row.competencyId === competencyId),
                }),
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));
    }

    return {
      key: teamCardKey(sprint.id, teamId),
      sprintId: sprint.id,
      sprintName: sprint.name,
      teamId,
      teamName: teamName(teamId),
      periodIds,
      average: score.average,
      people: score.count,
      distinctPeople: input.participants ? participantIds(input.participants, periodIds).size : null,
      submitted: sumForms(periodIds, (row) => Math.min(row.completedCount, row.assignedCount)),
      expected: sumForms(periodIds, (row) => row.assignedCount),
      history,
      competencies,
    };
  });
}
