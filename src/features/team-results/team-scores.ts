// Ekip genel ve yetkinlik puanları (US 6.3.1, T6.3.1-01). Saf fonksiyon: veritabanına bağlanmaz.
//
// - Genel puan: dönemin kayıtlı sprint ortalaması (deg360.period_results.average_score). Bu ortalama
//   yalnızca geçerli genel puanı olan katılımcılardan oluşur; eksik ya da akran eşiği altında kalan
//   katılımcı ortalamaya girmez (AC4). Satır yoksa ya da ortalama boşsa puan hesaplanamadı sayılır (AC5).
// - Yetkinlik puanı: ilişki bazında, katılımcıların birleşik sonuçlarının (rater_id boş satır) ortalaması.
//   Puanı olmayan ya da eşik nedeniyle gizlenen sonuç ortalamaya girmez, sıfır sayılmaz (AC4).
//   Geçerli sonuç yoksa puan null'dur; ekran "Hesaplanamadı" yazar (AC5).
import { MIN_ANONYMOUS_RATER_COUNT } from "@/features/results/result-rows";
import { RELATIONS, type Relation } from "@/features/results/calculate-results";

export type TeamPeriod = {
  periodId: string;
  teamId: number;
  teamName: string;
  /** Aynı ekip sprintte birden çok kez görünüyorsa kartları ayırmak için dönem adı; yoksa null. */
  periodLabel?: string | null;
};

export type PeriodAverage = {
  periodId: string;
  /** deg360.period_results.average_score; geçerli genel puan yoksa null. */
  averageScore: number | null;
};

export type ParticipantResultRow = {
  periodId: string;
  participantId: string;
  competencyId: string | null;
  relation: string | null;
  raterId: string | null;
  score: number | null;
  raterCount: number;
  hiddenByThreshold: boolean;
};

export type CompetencyName = { id: string; name: string };

export type RelationScore = {
  relation: Relation;
  /** Yuvarlanmamış ortalama; geçerli sonuç yoksa null (AC5). */
  score: number | null;
  /** Ortalamaya giren katılımcı sayısı. */
  participantCount: number;
};

export type TeamCompetencyScore = {
  competencyId: string;
  name: string;
  relations: RelationScore[];
};

export type TeamScore = {
  periodId: string;
  teamId: number;
  teamName: string;
  periodLabel: string | null;
  /** Ekip genel puanı; hesaplanamadıysa null (AC5). */
  overall: number | null;
  competencies: TeamCompetencyScore[];
};

const MISSING_COMPETENCY_NAME = "Adı bilinmeyen yetkinlik";

function isRelation(value: string | null): value is Relation {
  return value !== null && (RELATIONS as readonly string[]).includes(value);
}

/** Akran sonucu eşik altındaysa (işaretli ya da az değerlendirici) gizli sayılır. */
function isHidden(row: ParticipantResultRow): boolean {
  if (row.hiddenByThreshold) return true;
  return row.relation === "teammate" && row.raterCount < MIN_ANONYMOUS_RATER_COUNT;
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function buildTeamScores(input: {
  teams: readonly TeamPeriod[];
  periodAverages: readonly PeriodAverage[];
  participantResults: readonly ParticipantResultRow[];
  competencies: readonly CompetencyName[];
}): TeamScore[] {
  const averageByPeriod = new Map(input.periodAverages.map((row) => [row.periodId, row.averageScore]));
  const nameByCompetency = new Map(input.competencies.map((c) => [c.id, c.name]));

  // periodId → competencyId → relation → katılımcı puanları
  const scores = new Map<string, Map<string, Map<Relation, number[]>>>();
  for (const row of input.participantResults) {
    if (row.raterId !== null || row.competencyId === null || !isRelation(row.relation)) continue;
    if (row.score === null || isHidden(row)) continue;

    const byCompetency = scores.get(row.periodId) ?? new Map<string, Map<Relation, number[]>>();
    const byRelation = byCompetency.get(row.competencyId) ?? new Map<Relation, number[]>();
    const list = byRelation.get(row.relation) ?? [];
    list.push(row.score);
    byRelation.set(row.relation, list);
    byCompetency.set(row.competencyId, byRelation);
    scores.set(row.periodId, byCompetency);
  }

  // Bir yetkinliğin satırı bütün ilişkilerde gizli olsa da ekipte görünsün: listeyi bütün satırlardan kur.
  const competencyIdsByPeriod = new Map<string, Set<string>>();
  for (const row of input.participantResults) {
    if (row.competencyId === null || !isRelation(row.relation)) continue;
    const set = competencyIdsByPeriod.get(row.periodId) ?? new Set<string>();
    set.add(row.competencyId);
    competencyIdsByPeriod.set(row.periodId, set);
  }

  return input.teams
    .map((team) => {
      const byCompetency = scores.get(team.periodId);
      const competencies = [...(competencyIdsByPeriod.get(team.periodId) ?? [])]
        .map((competencyId): TeamCompetencyScore => ({
          competencyId,
          name: nameByCompetency.get(competencyId) ?? MISSING_COMPETENCY_NAME,
          relations: RELATIONS.map((relation) => {
            const values = byCompetency?.get(competencyId)?.get(relation) ?? [];
            return { relation, score: average(values), participantCount: values.length };
          }),
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name, "tr") || a.competencyId.localeCompare(b.competencyId));

      return {
        periodId: team.periodId,
        teamId: team.teamId,
        teamName: team.teamName,
        periodLabel: team.periodLabel ?? null,
        overall: averageByPeriod.get(team.periodId) ?? null,
        competencies,
      };
    })
    .toSorted((a, b) => a.teamName.localeCompare(b.teamName, "tr") || a.teamId - b.teamId);
}
