// Sonuçlar özetinin yetkinlik değişimi tablosu (086, CU-z8r3febjb0): sprint puan kartlarının altında, her yetkinlik için
// sprint başına önceki döneme göre değişim. Saf fonksiyonlar: veritabanına bağlanmaz. Puanlar participant_results'ın
// birleşik yetkinlik satırlarından (rater_type ve rater_id boş) gelir; okuma load-team-results.ts'de.
//
// Değişim sprint değişimiyle aynı kuraldadır: aynı adlı sprintin bir önceki dönemine göre, ekranda görünen (2 basamağa
// yuvarlanmış) puanların farkı.
import type { OverviewCompetencyRow } from "./overview-rows";

/** Tablo başlığındaki sprint: değerler sprint puan kartıyla aynıdır (puan, değişim, "Kasım'da 4,20"). */
export type CompetencyChangeSprint = {
  sprintId: number;
  name: string;
  score: number | null;
  delta: number | null;
  /** "Kasım'da 4,20"; önceki puan yoksa null. */
  previousCaption: string | null;
  /** Alt satır: "5 arttı, 1 azaldı", "6 yetkinlik arttı"; karşılaştırılan yetkinlik yoksa null. */
  summary: string | null;
  /** Sprintin puanı düştü: sütun baştan sona hafif kırmızı zeminle gösterilir. */
  falling: boolean;
};

export type CompetencyChangeRow = {
  competencyId: string;
  name: string;
  /** `sprints` sırasıyla, sprint başına değişim (2 basamak); bir taraf yoksa null ("—"). */
  changes: (number | null)[];
};

export type CompetencyChangeTable = {
  sprints: CompetencyChangeSprint[];
  rows: CompetencyChangeRow[];
  /** Tablodaki en büyük mutlak değişim; çubuk uzunluğu buna göre (changeBarPercent). */
  maxChange: number;
};

function round2(value: number): number {
  const rounded = Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

const isScore = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Yetkinlik değişimi: iki puan 2 basamağa yuvarlanır, farkı 2 basamağa yuvarlanır (sprint değişimindeki scoreDelta ile
 * aynı: ekranda görünen puanların farkı). Biri yoksa null.
 */
export function competencyDelta(current: number | null | undefined, previous: number | null | undefined): number | null {
  if (!isScore(current) || !isScore(previous)) return null;
  return round2(round2(current) - round2(previous));
}

/**
 * Dönemlerdeki katılımcıların birleşik yetkinlik puanlarının ortalaması, yetkinlik başına (Program geneli yetkinlik
 * ortalamasıyla aynı: her dönem × katılımcı bir kez ve eşit girer). Boş puan ortalamaya girmez; puanı hiç olmayan
 * yetkinlik null.
 */
export function averageCompetencyScores(
  periodIds: Iterable<string>,
  scores: readonly { periodId: string; competencyId: string; score: number | null }[],
): Map<string, number | null> {
  const ids = new Set(periodIds);
  const sums = new Map<string, { total: number; count: number }>();
  for (const row of scores) {
    if (!ids.has(row.periodId)) continue;
    const sum = sums.get(row.competencyId) ?? { total: 0, count: 0 };
    if (isScore(row.score)) {
      sum.total += row.score;
      sum.count += 1;
    }
    sums.set(row.competencyId, sum);
  }
  return new Map([...sums].map(([id, sum]) => [id, sum.count === 0 ? null : sum.total / sum.count]));
}

/**
 * Çubuğun uzunluğu, eksenin bir yanının yüzdesi (0–100): |değişim| ÷ tablodaki en büyük |değişim|. Değişim yoksa ya da
 * ölçek 0 ise 0.
 */
export function changeBarPercent(change: number | null, maxChange: number): number {
  if (!isScore(change) || !isScore(maxChange) || maxChange <= 0) return 0;
  return Math.min(100, (Math.abs(change) / maxChange) * 100);
}

/** Tablodaki en büyük mutlak değişim; değişim yoksa 0. */
export function maxAbsChange(changes: Iterable<number | null>): number {
  let max = 0;
  for (const change of changes) if (isScore(change)) max = Math.max(max, Math.abs(change));
  return max;
}

/**
 * Sprint sütununun alt satırı: "5 arttı, 1 azaldı"; hepsi aynı yöndeyse "6 yetkinlik arttı" / "6 yetkinlik azaldı" /
 * "6 yetkinlik değişmedi"; değişmeyen varsa "4 arttı, 1 azaldı, 1 değişmedi". Karşılaştırılan yetkinlik yoksa null.
 */
export function competencySummary(changes: readonly (number | null)[]): string | null {
  const compared = changes.filter(isScore);
  if (compared.length === 0) return null;
  const counts = [
    { count: compared.filter((change) => change > 0).length, word: "arttı" },
    { count: compared.filter((change) => change < 0).length, word: "azaldı" },
    { count: compared.filter((change) => change === 0).length, word: "değişmedi" },
  ].filter((part) => part.count > 0);
  if (counts.length === 1) return `${counts[0].count} yetkinlik ${counts[0].word}`;
  return counts.map((part) => `${part.count} ${part.word}`).join(", ");
}

/**
 * Tablonun modeli. Sütunlar `sprints` sırasındadır (sprint puan kartlarıyla aynı). Yetkinlikler satırlarda ilk
 * göründükleri sıradadır (gerçek veride ada göre, overview-rows.ts). Önceki dönem yoksa ya da hiçbir yetkinliğin
 * değişimi hesaplanamıyorsa null: tablo gösterilmez.
 */
export function buildCompetencyChangeTable(input: {
  sprints: readonly Omit<CompetencyChangeSprint, "summary" | "falling">[];
  rows: readonly OverviewCompetencyRow[];
  currentIterationId: number;
  previousIterationId: number | null;
}): CompetencyChangeTable | null {
  const { previousIterationId } = input;
  if (previousIterationId === null || input.sprints.length === 0) return null;

  const competencies = new Map<string, string>();
  for (const row of input.rows) {
    if (row.iterationId !== input.currentIterationId && row.iterationId !== previousIterationId) continue;
    if (!competencies.has(row.competencyId)) competencies.set(row.competencyId, row.name);
  }
  const scoreOf = (iterationId: number, sprintId: number, competencyId: string) =>
    input.rows.find(
      (row) => row.iterationId === iterationId && row.sprintId === sprintId && row.competencyId === competencyId,
    )?.average;

  const rows: CompetencyChangeRow[] = [...competencies].map(([competencyId, name]) => ({
    competencyId,
    name,
    changes: input.sprints.map((sprint) =>
      competencyDelta(
        scoreOf(input.currentIterationId, sprint.sprintId, competencyId),
        scoreOf(previousIterationId, sprint.sprintId, competencyId),
      ),
    ),
  }));
  if (!rows.some((row) => row.changes.some(isScore))) return null;

  return {
    sprints: input.sprints.map((sprint, index) => ({
      ...sprint,
      summary: competencySummary(rows.map((row) => row.changes[index])),
      falling: isScore(sprint.delta) && sprint.delta < 0,
    })),
    rows,
    maxChange: maxAbsChange(rows.flatMap((row) => row.changes)),
  };
}
