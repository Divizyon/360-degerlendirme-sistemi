// Kişi sayfası "Genel puan" (Efe, 22 Aralık 2026): kişinin o sprintte ALDIĞI değerlendirmelerden çıkan,
// veritabanında kayıtlı puanlar. Yeniden hesaplama yok; saf fonksiyonlar, veriyi data.ts okur.
// - Genel ve tür puanı: deg360.participant_type_scores (evaluation_type null = genel).
// - Yetkinlik puanı: deg360.participant_results, yalnız rater_id boş özet satırları (değerlendiren bazındaki
//   satırlar gösterilmez). rater_type null = yetkinliğin geneli; dolu = o ilişkinin puanı.
// - hidden_by_threshold: anonimlik eşiğinin altında (results kuralı); puan gösterilmez.

export type TypeScoreRow = { period_id: string; evaluation_type: string | null; score: number | string | null };
export type CompetencyResultRow = {
  period_id: string;
  competency_id: string | null;
  rater_type: string | null;
  rater_id: string | null;
  avg_score: number | string | null;
  hidden_by_threshold: boolean;
};

export type ScoreCell = { score: number | null; hidden: boolean };
export type PersonCompetencyScore = {
  competencyId: string;
  name: string;
  overall: ScoreCell;
  /** İlişki türüne göre (self, teammate, mentor...), veritabanındaki ilişki adıyla. */
  byRelation: { raterType: string; cell: ScoreCell }[];
};
export type PersonPeriodScores = {
  overall: number | null;
  types: { evaluationType: string; score: number | null }[];
  competencies: PersonCompetencyScore[];
};

const toNumber = (value: number | string | null): number | null => {
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const cellOf = (row: CompetencyResultRow): ScoreCell =>
  row.hidden_by_threshold ? { score: null, hidden: true } : { score: toNumber(row.avg_score), hidden: false };

/** Bir dönemin kayıtlı puanları. Yetkinlikler ada göre (tr) sıralanır; adı bilinmeyen "Yetkinlik" olur. */
export function buildPeriodScores(
  periodId: string,
  typeRows: readonly TypeScoreRow[],
  resultRows: readonly CompetencyResultRow[],
  competencyNames: ReadonlyMap<string, string>,
): PersonPeriodScores {
  const ownTypes = typeRows.filter((row) => row.period_id === periodId);
  const overallRow = ownTypes.find((row) => row.evaluation_type === null);

  const byCompetency = new Map<string, PersonCompetencyScore>();
  for (const row of resultRows) {
    if (row.period_id !== periodId || row.competency_id === null || row.rater_id !== null) continue;
    const entry = byCompetency.get(row.competency_id) ?? {
      competencyId: row.competency_id,
      name: competencyNames.get(row.competency_id) ?? "Yetkinlik",
      overall: { score: null, hidden: false },
      byRelation: [],
    };
    if (row.rater_type === null) entry.overall = cellOf(row);
    else entry.byRelation.push({ raterType: row.rater_type, cell: cellOf(row) });
    byCompetency.set(row.competency_id, entry);
  }

  return {
    overall: overallRow ? toNumber(overallRow.score) : null,
    types: ownTypes
      .filter((row) => row.evaluation_type !== null)
      .map((row) => ({ evaluationType: row.evaluation_type as string, score: toNumber(row.score) })),
    competencies: [...byCompetency.values()].sort((a, b) => a.name.localeCompare(b.name, "tr")),
  };
}
