// Sprint detay sayfasının (088) veri sözleşmesi ve modeli kuran saf fonksiyon. Arayüz (sprint-detail-view) yalnız bu
// modeli okur; örnek veri (sample.ts) ve gerçek veri (load-sprint-detail.ts) aynı fonksiyondan (buildSprintDetailModel)
// geçer. Okunamayan bölüm null olur ve arayüz o kartı gizler. Sprint puanı, değişimi, seyri, katılımı ve yetkinlik
// değişimleri sonuçlar özetiyle (buildResultsSummaryModel) aynı kurallardan gelir; iki ekranın sayıları aynıdır.
import { competencyDelta } from "@/features/team-results/competency-changes";
import type { ResultsOverviewData } from "@/features/team-results/overview-rows";
import {
  buildResultsSummaryModel,
  sprintPreviousCaption,
  toDative,
  toLocativeKi,
} from "@/features/team-results/results-overview";

import {
  attentionInsight,
  buildRecommendations,
  competencyHeadline,
  improvedPeopleStat,
  rankCaption,
  sprintRank,
  strengthInsight,
  trendInsight,
  type SprintDetailPerson,
} from "./insights";


export type SprintDetailInsightKind = "trend-up" | "trend-down" | "strength" | "attention";

export type SprintDetailInsight = { kind: SprintDetailInsightKind; title: string; body: string };

export type SprintDetailTrendPoint = { label: string; value: number | null };

export type SprintDetailCompetencyChangeRow = {
  name: string;
  previous: number | null;
  current: number | null;
  delta: number | null;
};

export type SprintDetailCompetencyScoreRow = {
  name: string;
  self: number | null;
  team: number | null;
  manager: number | null;
  average: number | null;
  delta: number | null;
  badge: "highest" | "lowest" | null;
};

export type SprintDetailRecommendation = { title: string; body: string };

export type SprintDetailModel = {
  key: string;
  sample: boolean;
  sprintName: string;
  iterationName: string;
  peopleCount: number | null;
  backHref: string;
  score: number | null;
  delta: number | null;
  /** "Kasım'da 4,20" */
  previousCaption: string | null;
  insights: SprintDetailInsight[];
  trend: { title: string; subtitle: string; points: SprintDetailTrendPoint[] };
  stats: {
    rank: { position: number; total: number; caption: string } | null;
    participation: { percent: number | null; submitted: number; expected: number } | null;
    improvedPeople: { improved: number; total: number; caption: string | null } | null;
    comments: { count: number; perPerson: number | null } | null;
  };
  competencyChange: {
    headline: string;
    previousLabel: string;
    currentLabel: string;
    footnote: string;
    rows: SprintDetailCompetencyChangeRow[];
  } | null;
  competencyScores: {
    subtitle: string;
    rows: SprintDetailCompetencyScoreRow[];
  } | null;
  recommendations: SprintDetailRecommendation[];
};

/** Yetkinliğin ilişki bazında puanı (gösterilen dönem): öz, ekip (akran), yönetici (mentor). */
export type SprintDetailRelationScore = {
  competencyId: string;
  self: number | null;
  team: number | null;
  manager: number | null;
};

export type SprintDetailInput = {
  key: string;
  sample: boolean;
  backHref: string;
  /** Sonuçlar özetinin verisi (overview-rows.ts): dönemler, sprint çizgileri, katılım ve birleşik yetkinlik puanları. */
  overview: ResultsOverviewData;
  /** Sprintin çizgi kimliği (OverviewRow.sprintId). */
  sprintId: number;
  /** Yetkinlik × ilişki puanları; okunamadıysa null (tablonun ÖZ / EKİP / YÖNETİCİ sütunları "—"). */
  relationScores: readonly SprintDetailRelationScore[] | null;
  /** Kişi genel puanları (gösterilen ve önceki dönem); okunamadıysa null (kişi kartı ve kişi önerileri gizlenir). */
  people: readonly SprintDetailPerson[] | null;
  /** Gösterilen dönemin yazılı yorum sayısı; okunamadıysa null (kart gizlenir). */
  commentCount: number | null;
};

const isScore = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

function round2(value: number | null | undefined): number | null {
  if (!isScore(value)) return null;
  const rounded = Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/** Grafik alt yazısının dönem aralığı: "Eylül – Aralık 2026"; yıllar farklıysa "Ekim 2025 – Ocak 2026". */
export function periodRangeLabel(
  first: { name: string; label: string },
  last: { name: string; label: string },
): string {
  if (first.name === last.name) return last.name;
  const year = (name: string) => /(\d{4})$/.exec(name.trim())?.[1];
  const sameYear = year(first.name) !== undefined && year(first.name) === year(last.name) && first.label !== first.name;
  return `${sameYear ? first.label : first.name} – ${last.name}`;
}

/**
 * Sprint detayının modeli. Sprint gösterilen dönemde yoksa null. Değişimler aynı adlı sprintin bir önceki dönemine
 * göredir (sonuçlar özetiyle aynı); yetkinlik farkları competencyDelta ile (yetkinlik değişimi tablosuyla aynı).
 */
export function buildSprintDetailModel(input: SprintDetailInput): SprintDetailModel | null {
  const { overview } = input;
  const summary = buildResultsSummaryModel(overview);
  const card = summary.cards.find((item) => item.sprintId === input.sprintId);
  if (!card) return null;

  const periods = overview.periods;
  const currentIndex = periods.findIndex((period) => period.iterationId === overview.iterationId);
  const current = periods[currentIndex] ?? {
    iterationId: overview.iterationId,
    name: overview.iterationName,
    label: overview.iterationName,
    shortLabel: overview.iterationName,
  };
  const previous = currentIndex > 0 ? periods[currentIndex - 1] : null;

  // Seyir: kartın noktaları (son ≤4 dönem); eksende ve cümlelerde ayın tam adı.
  const kept = periods.slice(Math.max(0, currentIndex + 1 - card.points.length), currentIndex + 1);
  const points = card.points.map((point, index) => ({ label: kept[index]?.label ?? point.label, value: point.value }));
  const firstPeriod = kept[0] ?? current;

  const rankInfo = isScore(card.score) ? sprintRank(card.name, summary.cards) : null;
  const rank = rankInfo
    ? { position: rankInfo.position, total: rankInfo.ranked.length, caption: rankCaption(rankInfo.ranked, rankInfo.position) }
    : null;

  // Yetkinlikler: sprint çizgisinin birleşik yetkinlik puanları, gösterilen ve önceki dönem.
  const competencyIds: { id: string; name: string }[] = [];
  for (const row of overview.competencyRows ?? []) {
    if (row.sprintId !== input.sprintId || row.iterationId !== current.iterationId) continue;
    if (!competencyIds.some((item) => item.id === row.competencyId)) competencyIds.push({ id: row.competencyId, name: row.name });
  }
  const scoreOf = (iterationId: number | undefined, competencyId: string) =>
    iterationId === undefined
      ? null
      : (overview.competencyRows?.find(
          (row) => row.iterationId === iterationId && row.sprintId === input.sprintId && row.competencyId === competencyId,
        )?.average ?? null);
  const competencyRows = competencyIds.map((competency) => {
    const currentScore = scoreOf(current.iterationId, competency.id);
    const previousScore = scoreOf(previous?.iterationId, competency.id);
    return {
      id: competency.id,
      name: competency.name,
      previous: round2(previousScore),
      current: round2(currentScore),
      delta: competencyDelta(currentScore, previousScore),
    };
  });

  const headline = previous ? competencyHeadline(competencyRows) : null;
  const competencyChange =
    previous && headline !== null
      ? {
          headline,
          previousLabel: previous.label,
          currentLabel: current.label,
          footnote: `Ortadaki çizgi ${previous.label} puanıdır. Çubuk ne kadar uzunsa ${toLocativeKi(current.label)} değişim o kadar büyüktür.`,
          rows: competencyRows.map(({ name, previous: before, current: now, delta }) => ({ name, previous: before, current: now, delta })),
        }
      : null;

  const relationById = new Map((input.relationScores ?? []).map((item) => [item.competencyId, item]));
  const averages = competencyRows.flatMap((row) => (isScore(row.current) ? [row.current] : []));
  const top = averages.length > 1 ? Math.max(...averages) : null;
  const bottom = averages.length > 1 ? Math.min(...averages) : null;
  const scoredRows = competencyRows.filter((row) => isScore(row.current));
  const competencyScores =
    scoredRows.length > 0
      ? {
          subtitle: [
            current.name,
            input.relationScores === null ? "yetkinlik ortalamaları" : "kim nasıl puanladı",
          ].join(" · ") + (previous && competencyChange ? ` ve ${toDative(previous.label)} göre değişim` : ""),
          rows: scoredRows.map((row) => {
            const relation = relationById.get(row.id);
            const badge: "highest" | "lowest" | null =
              top !== null && bottom !== null && top !== bottom
                ? row.current === top
                  ? "highest"
                  : row.current === bottom
                    ? "lowest"
                    : null
                : null;
            return {
              name: row.name,
              self: round2(relation?.self),
              team: round2(relation?.team),
              manager: round2(relation?.manager),
              average: row.current,
              delta: row.delta,
              badge,
            };
          }),
        }
      : null;

  const insights = [
    trendInsight({ sprintName: card.name, points, rank: rank && { position: rank.position, total: rank.total } }),
    strengthInsight(competencyRows),
    attentionInsight(competencyRows),
  ].filter((item) => item !== null);

  const people = card.people;
  return {
    key: input.key,
    sample: input.sample,
    sprintName: card.name,
    iterationName: current.name,
    peopleCount: people,
    backHref: input.backHref,
    score: card.score,
    delta: card.delta,
    previousCaption: sprintPreviousCaption(card, previous?.label ?? null),
    insights,
    trend: {
      title: `${card.name} puanının seyri`,
      subtitle: `${periodRangeLabel(firstPeriod, current)} genel puan ortalaması`,
      points,
    },
    stats: {
      rank,
      participation: card.participation.expected > 0 ? card.participation : null,
      improvedPeople: previous ? improvedPeopleStat(input.people) : null,
      comments:
        input.commentCount === null
          ? null
          : {
              count: input.commentCount,
              perPerson: people !== null && people > 0 ? Math.round(input.commentCount / people) : null,
            },
    },
    competencyChange,
    competencyScores,
    recommendations: buildRecommendations({ competencies: competencyRows, people: input.people }),
  };
}
