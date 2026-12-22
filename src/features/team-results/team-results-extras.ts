// Ekip sonuçları ekranının prototip ek alanları için saf hesaplar (CU-z8r3fedk9n, 2. tur).
// Yalnız zaten okunan tablolardan türetilir (period_results, participant_results); yeni puan kuralı yok:
// program genel puanı Program Geneli kartıyla aynı formülle (geçerli puan toplamı / sayısı) hesaplanır.

export type SprintTrendPoint = { sprintId: number; name: string; average: number | null };

/** A published period's weighted overall scores: their sum and count (deg360.period_results). */
export type PeriodTotal = { periodId: string; totalScore: number | null; scoredCount: number };

/**
 * Sprintin genel puanı (Efe, 21 Ara): sprintteki bütün yayımlanmış değerlendirmeler (turlar dahil), bütün
 * katılımcılar üzerinden. Her dönemin katılımcı genel puanları o dönemin kendi ağırlıklarıyla hesaplanmıştır
 * (period_results.total_score = geçerli genel puanların toplamı, scored_count = sayısı); ortalama
 * Σ toplam ÷ Σ sayı, yani her geçerli katılımcı puanı bir kez ve eşit girer. Sprint trendi, sprint
 * karşılaştırması ve program seviyesi bu tek fonksiyonu kullanır. Puan yoksa average null.
 */
export function sprintScore(
  periodIds: Iterable<string>,
  totals: readonly PeriodTotal[],
): { average: number | null; count: number } {
  const ids = new Set(periodIds);
  let total = 0;
  let count = 0;
  for (const row of totals) {
    if (!ids.has(row.periodId) || row.totalScore === null || row.scoredCount === 0) continue;
    total += row.totalScore;
    count += row.scoredCount;
  }
  return { average: count === 0 ? null : total / count, count };
}

/** Sprint trendi: her sprintin genel puanı (sprintScore). Sprintler eskiden yeniye sıralı verilir. */
export function buildSprintTrend(input: {
  sprintsOldestFirst: readonly { id: number; name: string }[];
  /** Yayımlanmış sprint dönemleri. */
  periods: readonly { id: string; sprintId: number }[];
  totals: readonly PeriodTotal[];
}): SprintTrendPoint[] {
  return input.sprintsOldestFirst.map((sprint) => ({
    sprintId: sprint.id,
    name: sprint.name,
    average: sprintScore(
      input.periods.filter((period) => period.sprintId === sprint.id).map((period) => period.id),
      input.totals,
    ).average,
  }));
}

export type SprintComparisonRow = {
  sprintId: number;
  name: string;
  /** Yayımlanmış en az bir değerlendirmesi var mı. */
  published?: boolean;
  /** Sprintin bitiş tarihi, ör. "14 Oca". */
  endsLabel?: string;
  /** sprintScore; yayımlanmış puanı yoksa null. */
  average: number | null;
  /** Yayımlanmış dönemlerindeki tamamlanan görev yüzdesi; görev bilgisi yoksa null. */
  percent: number | null;
};

/**
 * "Sprint karşılaştırması" (Efe, 21 Ara): seçili sprintin iterasyonundaki her sprint bir satır, eskiden
 * yeniye; puan sprintScore. Kesikli çizgi (programAverage) bu sprintlerin bütün dönemleri birlikte,
 * aynı formülle. Katılım: sprintin yayımlanmış dönemlerinde tamamlanan / atanan görev.
 */
export function buildSprintComparison(input: {
  sprintsOldestFirst: readonly { id: number; name: string; endsLabel?: string }[];
  periods: readonly { id: string; sprintId: number }[];
  totals: readonly PeriodTotal[];
  participation?: readonly { periodId: string; assignedCount: number; completedCount: number }[];
}): { rows: SprintComparisonRow[]; programAverage: number | null } {
  const sprintIds = new Set(input.sprintsOldestFirst.map((sprint) => sprint.id));
  const rows = input.sprintsOldestFirst.map((sprint) => {
    const periodIds = new Set(input.periods.filter((p) => p.sprintId === sprint.id).map((p) => p.id));
    let assigned = 0;
    let completed = 0;
    for (const row of input.participation ?? []) {
      if (!periodIds.has(row.periodId)) continue;
      assigned += row.assignedCount;
      completed += row.completedCount;
    }
    return {
      sprintId: sprint.id,
      name: sprint.name,
      published: periodIds.size > 0,
      ...(sprint.endsLabel ? { endsLabel: sprint.endsLabel } : {}),
      average: sprintScore(periodIds, input.totals).average,
      percent: assigned === 0 ? null : Math.round((completed * 100) / assigned),
    };
  });
  const programAverage = sprintScore(
    input.periods.filter((p) => sprintIds.has(p.sprintId)).map((p) => p.id),
    input.totals,
  ).average;
  return { rows, programAverage };
}

type TeamExtreme = { name: string; score: number };

/**
 * Sprintin en yüksek ve en düşük puanlı ekibi. Ekibin birden çok değerlendirmesi varsa puanı olan sonuncusu alınır. Puanlı
 * ikiden az ekip varsa ya da hepsi aynı puandaysa null (karşılaştırma yok).
 */
export function teamExtremes(
  teams: readonly { teamId: number; teamName: string; round?: number; overall: number | null }[],
): { highest: TeamExtreme; lowest: TeamExtreme } | null {
  const latest = new Map<number, { name: string; score: number; round: number }>();
  for (const { teamId, teamName, round = 1, overall } of teams) {
    if (overall === null || round < (latest.get(teamId)?.round ?? 0)) continue;
    latest.set(teamId, { name: teamName, score: overall, round });
  }
  const sorted = [...latest.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "tr"));
  const [highest, lowest] = [sorted.at(0), sorted.at(-1)];
  if (!highest || !lowest || highest.score === lowest.score) return null;
  return { highest: { name: highest.name, score: highest.score }, lowest: { name: lowest.name, score: lowest.score } };
}

/** Seçili sprintin bir önceki (daha eski) sprinte göre farkı; ikisinden biri yoksa null. */
export function previousSprintDelta(trend: readonly SprintTrendPoint[], sprintId: number): number | null {
  const index = trend.findIndex((point) => point.sprintId === sprintId);
  if (index <= 0) return null;
  const current = trend[index].average;
  const previous = trend[index - 1].average;
  return current === null || previous === null ? null : current - previous;
}

export type TeamCompetencyAverage = { periodId: string; competencyId: string; average: number | null };

/**
 * Ekip × yetkinlik ısı haritası: dönemdeki katılımcıların birleşik yetkinlik puanlarının (rater_type boş)
 * ortalaması. Boş puan ortalamaya girmez ve sıfır sayılmaz.
 */
export function buildTeamCompetencyAverages(
  rows: readonly { periodId: string; competencyId: string | null; score: number | null }[],
): TeamCompetencyAverage[] {
  const groups = new Map<string, { periodId: string; competencyId: string; values: number[] }>();
  for (const row of rows) {
    if (row.competencyId === null) continue;
    const key = `${row.periodId}|${row.competencyId}`;
    const group = groups.get(key) ?? { periodId: row.periodId, competencyId: row.competencyId, values: [] };
    if (row.score !== null && Number.isFinite(row.score)) group.values.push(row.score);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    periodId: group.periodId,
    competencyId: group.competencyId,
    average: group.values.length === 0 ? null : group.values.reduce((a, b) => a + b, 0) / group.values.length,
  }));
}
