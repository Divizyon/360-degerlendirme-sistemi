// Sonuçlar sayfasının "Sprint sonuçları" özeti (086; Tech Lead ve PO kararı, 23 Aralık): genel puan ortalaması, katılım,
// başlık cümlesi ve gösterilen dönemin her sprinti için bir grup; grubun içinde o sprintteki her ekip bir sütun ve bir
// puan kartı. Saf fonksiyonlar: veritabanına bağlanmaz. Kart verisi team-overview-rows.ts'de kurulur.
//
// Değişim ve mini grafik ekibin önceki dönem tabanına göredir (a/b/c kuralı, team-baseline.ts): kartta hangi tabanın
// kullanıldığı yazılır ("Kasım'da 4,08", "Üyelerin Kasım puanı 4,05", "Yeni ekip").
import { buildTeamCompetencyChangeTable, type CompetencyChangeTable } from "./competency-changes";
import { MAX_SPARK_PERIODS, type OverviewPeriodScore, type ResultsOverviewData } from "./overview-rows";
import {
  compareColumns,
  formatScore,
  headline,
  overallAverage,
  participation,
  roundScore,
  scoreDelta,
  subtitle,
  teamDetailHref,
  toLocative,
  trendOf,
  type Participation,
  type SprintColumn,
} from "./results-overview";
import type { BaselineSource, TeamBaseline } from "./team-baseline";
import type { OverviewTeamRow } from "./team-overview-rows";

/** Mini grafiğin bir noktası; `source` noktanın kaynağı: gösterilen dönem ya da önceki dönemin tabanı (a/b). */
export type TeamSparkPoint = { label: string; value: number | null; source: BaselineSource | "current" | null };

/** Büyük karttaki ekip sütunu. */
export type TeamColumn = {
  /** Tekil anahtar: "<sprintId>-<teamId>". */
  key: string;
  sprintId: number;
  sprintName: string;
  teamId: number;
  /** Ekip adı (sütunun ve kartın başlığı). */
  name: string;
  /** Kartın gösterilen dönemdeki farklı kişi sayısı ("N kişi"); bilinmiyorsa null. */
  people: number | null;
  /** Gösterilen dönemdeki puan, 2 basamak; puan yoksa null. */
  score: number | null;
  /** Önceki dönem tabanına göre fark, 2 basamak; taban yoksa null. */
  delta: number | null;
  trend: SprintColumn["trend"];
  /** Son ≤4 dönem, eskiden yeniye; sonuncusu gösterilen dönem. Tabanı olmayan dönem null. */
  points: TeamSparkPoint[];
  /** Önceki dönemin `points` içindeki sırası; taban yoksa null. */
  previousIndex: number | null;
  /** Bir önceki dönemin tabanı (a/b); yoksa null. */
  baseline: TeamBaseline | null;
  /**
   * Hangi tabanla karşılaştırıldı: "Kasım'da 4,08" (a), "Üyelerin Kasım puanı 4,05" (b), "Yeni ekip" (c). Önceki dönem
   * hiç yoksa null.
   */
  baselineCaption: string | null;
  /** Ekip detayı (teamDetailHref). */
  href: string;
};

/** Büyük kartın altındaki ekip puan kartı: sütunla aynı değerler ve kartın katılımı. */
export type TeamCard = TeamColumn & { participation: Participation };

/** Gösterilen dönemin bir sprinti: ekip sütunları (değişime göre) ve kartları (ekip adına göre). */
export type TeamSummaryGroup = {
  sprintId: number;
  sprintName: string;
  columns: TeamColumn[];
  cards: TeamCard[];
};

export type TeamSummaryModel = {
  average: number | null;
  averageDelta: number | null;
  /** Önceki dönemin genel puanı: o dönemin bütün yayımlanmış sprint dönemlerinden. */
  previousAverage: number | null;
  /** "Kasım'da 4,08": özet satırındaki gri yazı; önceki puan yoksa null. */
  previousCaption: string | null;
  participation: Participation;
  headline: string;
  subtitle: string;
  sprintCount: number;
  /** Farklı ekip sayısı. */
  teamCount: number;
  peopleCount: number | null;
  /** Sprint başlangıcı sırasında. */
  groups: TeamSummaryGroup[];
  /** Kartların altındaki yetkinlik değişimi tablosu; sütunlar kartların sırasıyla. Yoksa null (tablo gösterilmez). */
  competencyChanges: CompetencyChangeTable | null;
};

/**
 * Kartta tabanın yazısı: (a) "Kasım'da 4,08", (b) "Üyelerin Kasım puanı 4,05", (c) taban yoksa "Yeni ekip".
 * `previousLabel` önceki dönemin cümledeki adıdır ("Kasım").
 */
export function baselineCaption(baseline: TeamBaseline | null, previousLabel: string): string {
  if (baseline === null) return "Yeni ekip";
  const value = formatScore(baseline.value);
  return baseline.source === "team" ? `${toLocative(previousLabel)} ${value}` : `Üyelerin ${previousLabel} puanı ${value}`;
}

/** Özetin modeli: ResultsOverviewData.teamRows'tan; kart yoksa grup da yoktur. */
export function buildTeamSummaryModel(data: ResultsOverviewData): TeamSummaryModel {
  const periods = data.periods;
  const currentIndex = periods.findIndex((period) => period.iterationId === data.iterationId);
  const current = periods[currentIndex] ?? { iterationId: data.iterationId, label: data.iterationName, shortLabel: data.iterationName };
  const previous = currentIndex > 0 ? periods[currentIndex - 1] : null;
  const teamRows = data.teamRows ?? [];

  // Dönemin genel puanı bütün yayımlanmış sprint dönemlerinden (periodScores); yoksa kartlardan. İkisi de kişi sayısına
  // göre ağırlıklı (overallAverage = Σ toplam ÷ Σ sayı, sprintScore ile aynı kural).
  const scoresOf = (iterationId: number): readonly Pick<OverviewPeriodScore, "average" | "people">[] => {
    const scores = data.periodScores?.filter((score) => score.iterationId === iterationId) ?? [];
    if (scores.length > 0) return scores;
    return iterationId === current.iterationId ? teamRows : [];
  };
  const average = overallAverage(scoresOf(current.iterationId));
  const previousAverage = previous ? overallAverage(scoresOf(previous.iterationId)) : null;

  const kept = periods.slice(Math.max(0, currentIndex + 1 - MAX_SPARK_PERIODS), currentIndex + 1);
  const previousPointIndex = previous ? kept.length - 2 : null;

  const toColumn = (row: OverviewTeamRow): TeamColumn => {
    const baselineOf = (iterationId: number) =>
      row.history.find((item) => item.iterationId === iterationId)?.baseline ?? null;
    const points = kept.map((period): TeamSparkPoint => {
      if (period.iterationId === current.iterationId) {
        const value = roundScore(row.average);
        return { label: period.shortLabel, value, source: value === null ? null : "current" };
      }
      const baseline = baselineOf(period.iterationId);
      return { label: period.shortLabel, value: roundScore(baseline?.value), source: baseline?.source ?? null };
    });
    const baseline = previous ? baselineOf(previous.iterationId) : null;
    const score = roundScore(row.average);
    const delta = scoreDelta(score, roundScore(baseline?.value));
    return {
      key: row.key,
      sprintId: row.sprintId,
      sprintName: row.sprintName,
      teamId: row.teamId,
      name: row.teamName,
      people: row.distinctPeople,
      score,
      delta,
      trend: trendOf(delta),
      points,
      previousIndex: baseline === null ? null : previousPointIndex,
      baseline,
      baselineCaption: previous ? baselineCaption(baseline, previous.label) : null,
      href: teamDetailHref({ sprintId: row.sprintId, teamId: row.teamId, iterationId: data.iterationId }),
    };
  };

  // Gruplar: kart satırlarının sırası (sprint başlangıcı, sonra ekip adı) korunur.
  const groups: TeamSummaryGroup[] = [];
  for (const row of teamRows) {
    let group = groups.find((item) => item.sprintId === row.sprintId);
    if (!group) {
      group = { sprintId: row.sprintId, sprintName: row.sprintName, columns: [], cards: [] };
      groups.push(group);
    }
    const column = toColumn(row);
    group.columns.push(column);
    group.cards.push({ ...column, participation: participation([row]) });
  }
  for (const group of groups) group.columns = group.columns.toSorted(compareColumns);

  const columns = groups.flatMap((group) => group.columns);
  const cards = groups.flatMap((group) => group.cards);
  // Hiçbir ekip önceki dönemle karşılaştırılamadıysa (bütün farklar boş) alt yazı karşılaştırma söylemez.
  const compared = columns.some((column) => column.delta !== null);

  const competencyChanges = previous
    ? buildTeamCompetencyChangeTable(
        cards.map((card) => ({
          key: card.key,
          sprintId: card.sprintId,
          name: card.name,
          score: card.score,
          delta: card.delta,
          previousCaption: card.baselineCaption,
          competencies: teamRows.find((row) => row.key === card.key)?.competencies ?? [],
        })),
      )
    : null;

  return {
    average,
    averageDelta: scoreDelta(average, previousAverage),
    previousAverage,
    previousCaption: previous && previousAverage !== null ? `${toLocative(previous.label)} ${formatScore(previousAverage)}` : null,
    participation: participation(teamRows),
    headline: headline(columns, previous !== null, "team"),
    subtitle: subtitle(previous && compared ? previous.label : null, current.label, "team"),
    sprintCount: groups.length,
    teamCount: new Set(teamRows.map((row) => row.teamId)).size,
    peopleCount: data.peopleCount,
    groups,
    competencyChanges,
  };
}
