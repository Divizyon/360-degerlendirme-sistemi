// Ekip detayı sayfasının (088; sprint + ekip) veri sözleşmesi ve modeli kuran saf fonksiyon. Arayüz
// (sprint-detail-view) yalnız bu modeli okur; gerçek veri load-sprint-detail.ts'den gelir. Okunamayan bölüm null olur ve
// arayüz o kartı gizler. Ekibin puanı, değişimi (önceki dönem tabanı: a/b/c kuralı, team-baseline.ts), seyri, katılımı ve
// yetkinlik değişimleri sonuçlar özetiyle (buildTeamSummaryModel) aynı kurallardan gelir; iki ekranın sayıları aynıdır.
import { competencyDelta } from "@/features/team-results/competency-changes";
import type { ResultsOverviewData } from "@/features/team-results/overview-rows";
import { toDative, toLocativeKi } from "@/features/team-results/results-overview";
import type { BaselineSource } from "@/features/team-results/team-baseline";
import { buildTeamSummaryModel } from "@/features/team-results/team-summary";

import {
  attentionInsight,
  buildRecommendations,
  competencyHeadline,
  improvedPeopleStat,
  rankCaption,
  strengthInsight,
  teamRank,
  trendInsight,
  type TeamDetailPerson,
} from "./insights";

export type TeamDetailInsightKind = "trend-up" | "trend-down" | "strength" | "attention";

export type TeamDetailInsight = { kind: TeamDetailInsightKind; title: string; body: string };

export type TeamDetailTrendPoint = { label: string; value: number | null };

export type TeamDetailCompetencyChangeRow = {
  name: string;
  previous: number | null;
  current: number | null;
  delta: number | null;
};

export type TeamDetailCompetencyScoreRow = {
  name: string;
  self: number | null;
  team: number | null;
  manager: number | null;
  average: number | null;
  delta: number | null;
  badge: "highest" | "lowest" | null;
};

export type TeamDetailRecommendation = { title: string; body: string };

export type TeamDetailModel = {
  /** Ekip adı (sayfa başlığı). */
  teamName: string;
  sprintName: string;
  iterationName: string;
  peopleCount: number | null;
  backHref: string;
  score: number | null;
  delta: number | null;
  /** Önceki dönem tabanı ve kaynağı: "Kasım'da 4,20", "Üyelerin Kasım puanı 4,05", "Yeni ekip"; önceki dönem yoksa null. */
  previousCaption: string | null;
  insights: TeamDetailInsight[];
  trend: { title: string; subtitle: string; points: TeamDetailTrendPoint[] };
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
    rows: TeamDetailCompetencyChangeRow[];
  } | null;
  competencyScores: {
    subtitle: string;
    rows: TeamDetailCompetencyScoreRow[];
  } | null;
  recommendations: TeamDetailRecommendation[];
};

/** Yetkinliğin ilişki bazında puanı (ekibin gösterilen dönemi): öz, ekip (akran), yönetici (mentor). */
export type TeamDetailRelationScore = {
  competencyId: string;
  self: number | null;
  team: number | null;
  manager: number | null;
};

export type TeamDetailInput = {
  backHref: string;
  /** Sonuçlar özetinin verisi (overview-rows.ts): dönemler ve sprint + ekip kartları (teamRows). */
  overview: ResultsOverviewData;
  sprintId: number;
  /** ortak.squads.id */
  teamId: number;
  /** Yetkinlik × ilişki puanları; okunamadıysa null (tablonun ÖZ / EKİP / YÖNETİCİ sütunları "—"). */
  relationScores: readonly TeamDetailRelationScore[] | null;
  /**
   * Ekibin kişilerinin genel puanları (gösterilen ve önceki dönem); okunamadıysa null (kişi kartı gizlenir). Direktörde
   * adlar null'dır (ADR-0005): kişi önerisi çıkmaz, kartta yalnız sayı kalır.
   */
  people: readonly TeamDetailPerson[] | null;
  /** Ekibin gösterilen dönemdeki yazılı yorum sayısı; okunamadıysa null (kart gizlenir). */
  commentCount: number | null;
};

const isScore = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

function round2(value: number | null | undefined): number | null {
  if (!isScore(value)) return null;
  const rounded = Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/** "Kasım", "Ekim ve Kasım", "Eylül, Ekim ve Kasım". */
function joinLabels(labels: readonly string[]): string {
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} ve ${labels.at(-1)}`;
}

/**
 * Yetkinlik değişimi kartının dipnotu: ortadaki çizginin hangi tabandan geldiği (a: ekibin puanı, b: üyelerin puanı).
 */
export function competencyFootnote(
  sources: ReadonlySet<BaselineSource>,
  previousLabel: string,
  currentLabel: string,
): string {
  const line =
    sources.size === 1 && sources.has("team")
      ? `Ortadaki çizgi ekibin ${previousLabel} puanıdır.`
      : sources.size === 1 && sources.has("members")
        ? `Ortadaki çizgi üyelerin ${previousLabel} puanıdır.`
        : `Ortadaki çizgi ${previousLabel} puanıdır (ekibin ya da üyelerin).`;
  return `${line} Çubuk ne kadar uzunsa ${toLocativeKi(currentLabel)} değişim o kadar büyüktür.`;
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
 * Ekip detayının modeli. Ekip gösterilen dönemde bu sprintte yoksa null. Değişimler ekibin bir önceki dönem tabanına
 * göredir (a/b/c, sonuçlar özetiyle aynı); yetkinlik farkları competencyDelta ile (yetkinlik değişimi tablosuyla aynı).
 */
export function buildTeamDetailModel(input: TeamDetailInput): TeamDetailModel | null {
  const { overview } = input;
  const summary = buildTeamSummaryModel(overview);
  const group = summary.groups.find((item) => item.sprintId === input.sprintId);
  const card = group?.cards.find((item) => item.teamId === input.teamId);
  const row = overview.teamRows?.find((item) => item.sprintId === input.sprintId && item.teamId === input.teamId);
  if (!group || !card || !row) return null;

  const periods = overview.periods;
  const currentIndex = periods.findIndex((period) => period.iterationId === overview.iterationId);
  const current = periods[currentIndex] ?? {
    iterationId: overview.iterationId,
    name: overview.iterationName,
    label: overview.iterationName,
    shortLabel: overview.iterationName,
  };
  const previous = currentIndex > 0 ? periods[currentIndex - 1] : null;

  // Seyir: kartın noktaları (son ≤4 dönem; önceki dönemler ekibin tabanı); eksende ve cümlelerde ayın tam adı.
  const kept = periods.slice(Math.max(0, currentIndex + 1 - card.points.length), currentIndex + 1);
  const points = card.points.map((point, index) => ({ label: kept[index]?.label ?? point.label, value: point.value }));
  const memberLabels = card.points.flatMap((point, index) =>
    point.source === "members" ? [kept[index]?.label ?? point.label] : [],
  );
  const firstPeriod = kept[0] ?? current;

  const rankInfo = isScore(card.score)
    ? teamRank(
        card.teamId,
        group.cards.map((item) => ({ teamId: item.teamId, name: item.name, score: item.score })),
      )
    : null;
  const rank = rankInfo
    ? { position: rankInfo.position, total: rankInfo.ranked.length, caption: rankCaption(rankInfo.ranked, rankInfo.position) }
    : null;

  // Yetkinlikler: kartın gösterilen dönem puanı ve önceki dönem tabanı (a/b/c).
  const competencyRows = row.competencies.map((competency) => ({
    id: competency.competencyId,
    name: competency.name,
    previous: round2(competency.baseline?.value),
    current: round2(competency.average),
    delta: competencyDelta(competency.average, competency.baseline?.value),
    source: competency.baseline?.source ?? null,
  }));

  const headline = previous ? competencyHeadline(competencyRows) : null;
  const sources = new Set(
    competencyRows.flatMap((item) => (item.source !== null && isScore(item.delta) ? [item.source] : [])),
  );
  const competencyChange =
    previous && headline !== null
      ? {
          headline,
          previousLabel: previous.label,
          currentLabel: current.label,
          footnote: competencyFootnote(sources, previous.label, current.label),
          rows: competencyRows.map(({ name, previous: before, current: now, delta }) => ({ name, previous: before, current: now, delta })),
        }
      : null;

  const relationById = new Map((input.relationScores ?? []).map((item) => [item.competencyId, item]));
  const averages = competencyRows.flatMap((item) => (isScore(item.current) ? [item.current] : []));
  const top = averages.length > 1 ? Math.max(...averages) : null;
  const bottom = averages.length > 1 ? Math.min(...averages) : null;
  const scoredRows = competencyRows.filter((item) => isScore(item.current));
  const competencyScores =
    scoredRows.length > 0
      ? {
          subtitle: [
            current.name,
            input.relationScores === null ? "yetkinlik ortalamaları" : "kim nasıl puanladı",
          ].join(" · ") + (previous && competencyChange ? ` ve ${toDative(previous.label)} göre değişim` : ""),
          rows: scoredRows.map((item) => {
            const relation = relationById.get(item.id);
            const badge: "highest" | "lowest" | null =
              top !== null && bottom !== null && top !== bottom
                ? item.current === top
                  ? "highest"
                  : item.current === bottom
                    ? "lowest"
                    : null
                : null;
            return {
              name: item.name,
              self: round2(relation?.self),
              team: round2(relation?.team),
              manager: round2(relation?.manager),
              average: item.current,
              delta: item.delta,
              badge,
            };
          }),
        }
      : null;

  const insights = [
    trendInsight({ teamName: card.name, points, rank: rank && { position: rank.position, total: rank.total } }),
    strengthInsight(competencyRows),
    attentionInsight(competencyRows),
  ].filter((item) => item !== null);

  const people = card.people;
  const subtitle = `${periodRangeLabel(firstPeriod, current)} genel puan ortalaması`;
  return {
    teamName: card.name,
    sprintName: card.sprintName,
    iterationName: current.name,
    peopleCount: people,
    backHref: input.backHref,
    score: card.score,
    delta: card.delta,
    previousCaption: card.baselineCaption,
    insights,
    trend: {
      title: `${card.name} puanının seyri`,
      subtitle:
        memberLabels.length === 0 ? subtitle : `${subtitle}. ${joinLabels(memberLabels)} için üyelerin puanı gösteriliyor.`,
      points,
    },
    stats: {
      rank,
      participation: card.participation.expected > 0 ? card.participation : null,
      improvedPeople: previous ? improvedPeopleStat(input.people, previous.label) : null,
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
