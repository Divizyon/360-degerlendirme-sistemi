// Pure calculation, anonymity enforcement, and loader for Tab B ("Değerlendirmelerim":
// published evaluations about the signed-in user) on /geri-bildirimler.
// NEVER reads participantId from URL; userId always comes from the verified session.
// No Supabase or Next.js imports.

import { RELATIONS, type Relation } from "@/features/results/calculate-results";
import { shuffleComments } from "@/features/results/rater-identity";
import {
  findScoreLevelId,
  type ScoreLevel,
} from "@/features/results/score-levels";
import {
  istanbulDay,
  resolveSelectedIteration,
  type RawIterationRow,
} from "@/features/results/iteration-completion";
import type { ActionResult } from "@/lib/action-result";
import type { Database } from "@/types/database";

export type ReceivedTypeFilter = "all" | Relation;
export type ReceivedContentFilter = "all" | "scores" | "comments";
export type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];
export type DbResultStatus = Database["deg360"]["Enums"]["result_status"];
export type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];

export type ReceivedEvaluationsSearchParams = {
  gorunum?: string | string[];
  donem?: string | string[];
  degerlendirme?: string | string[];
  tur?: string | string[];
  icerik?: string | string[];
};

export type ReceivedEvaluationsParams = {
  iterationId: string | null;
  periodId: string | null;
  typeFilter: ReceivedTypeFilter;
  contentFilter: ReceivedContentFilter;
};

export type ReceivedIterationOption = {
  id: string;
  name: string;
};

export type ReceivedPeriodOption = {
  id: string;
  iterationId: number | null;
  title: string;
  sprintName: string | null;
  teamName: string | null;
  status: Exclude<DbPeriodStatus, "draft">;
  resultStatus: DbResultStatus;
  startsAt: string;
};

export type ReceivedSelfTask = {
  assignmentId: string;
  status: DbAssignmentStatus;
  label: string;
  href: string;
};

export type RawMyResultRow = {
  periodId: string;
  competencyId: string | null;
  raterType: string | null;
  avgScore: number | null;
  raterCount: number | null;
  hiddenByThreshold: boolean;
};

export type RawMyScoreRow = {
  evaluationType: string | null;
  score: number | null;
  hidden: boolean;
};

export type RawMyCommentRow = {
  competencyId: string | null;
  competencyName: string | null;
  raterType: string | null;
  texts: string[];
};

export type RawMyWeightRow = {
  evaluationType: string;
  weight: number;
};

export type RawCompetencyRow = {
  id: string;
  name: string;
};

export type ReceivedRelationCard = {
  relation: Relation;
  label: string;
  subtitle: string;
  status: "scored" | "hidden" | "empty";
  score: number | null;
};

export type ReceivedCompetencyScore = {
  competencyId: string;
  competencyName: string;
  score: number | null;
  hidden: boolean;
};

export type ReceivedCommentItem = {
  relation: Relation;
  sourceLabel: string;
  competencyName: string | null;
  text: string;
};

export type ReceivedOverallScore =
  | { status: "scored"; score: number }
  | { status: "hidden" }
  | { status: "empty" };

export type ReceivedLevelInfo = {
  ordinal: number;
  label: string;
};

export type ReceivedEvaluationsData = {
  iterations: ReceivedIterationOption[];
  selectedIterationId: string | null;
  periods: ReceivedPeriodOption[];
  selectedPeriod: ReceivedPeriodOption | null;
  params: ReceivedEvaluationsParams;
  selfTask: ReceivedSelfTask | null;
  isPublished: boolean;
  hasResults: boolean;
  peerHidden: boolean;
  overall: ReceivedOverallScore;
  level: ReceivedLevelInfo | null;
  relationCards: ReceivedRelationCard[];
  competencies: ReceivedCompetencyScore[];
  /** Single-relation score and competencies when `typeFilter !== "all"`. */
  selectedTypeScore: ReceivedOverallScore;
  selectedTypeCompetencies: ReceivedCompetencyScore[];
  comments: ReceivedCommentItem[];
};

export type LoadReceivedEvaluationsDeps = {
  authorize: () => Promise<{ ok: true; userId: string } | { ok: false; message: string }>;
  fetchIterations: () => Promise<RawIterationRow[]>;
  fetchVisiblePeriods: (userId: string) => Promise<ReceivedPeriodOption[]>;
  fetchSelfTask: (
    userId: string,
    periodId: string,
  ) => Promise<{ id: string; status: DbAssignmentStatus } | null>;
  fetchMyResults: (periodId: string) => Promise<RawMyResultRow[]>;
  fetchMyScores: (periodId: string) => Promise<RawMyScoreRow[]>;
  fetchMyComments: (periodId: string) => Promise<RawMyCommentRow[]>;
  fetchMyWeights: (periodId: string) => Promise<RawMyWeightRow[]>;
  fetchScoreLevels: (periodId: string) => Promise<ScoreLevel[]>;
  fetchCompetencies: (ids: readonly string[]) => Promise<RawCompetencyRow[]>;
  now?: () => Date;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_PEER_RATERS = 3;

export const RECEIVED_TYPE_META: Record<
  Relation,
  { label: string; headingLabel: string; cardSubtitle: string; sourceLabel: string }
> = {
  self: {
    label: "Öz",
    headingLabel: "Öz",
    cardSubtitle: "Kendi yanıtım",
    sourceLabel: "Öz",
  },
  teammate: {
    label: "Akran",
    headingLabel: "Akran",
    cardSubtitle: "Anonim ortalama",
    sourceLabel: "Akran (anonim)",
  },
  mentor: {
    label: "Mentor",
    headingLabel: "Mentor",
    cardSubtitle: "Mentor kaynağı",
    sourceLabel: "Mentor",
  },
  program_team: {
    label: "Program yürütücüsü",
    headingLabel: "Program yürütücüsü",
    cardSubtitle: "Yürütücü kaynağı",
    sourceLabel: "Program yürütücüsü",
  },
};

export const RECEIVED_MESSAGES = {
  unpublished: "Henüz yayımlanmadı",
  noEvaluation: "Değerlendirme yok",
  noComments: "Yorum bulunmuyor",
  peerHidden: "Yeterli akran yanıtı bulunmuyor",
  peerAnonymityNote: "Akranın adı, bire bir formu veya verdiği tekil puan gösterilmez.",
} as const;

function firstParam(raw?: string | string[]): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim() : "";
}

function isRelation(value: string | null): value is Relation {
  return value !== null && (RELATIONS as readonly string[]).includes(value);
}

/** Parses URL query params. Intentionally ignores any participant/user id param. */
export function parseReceivedEvaluationsParams(
  params: ReceivedEvaluationsSearchParams,
): ReceivedEvaluationsParams {
  const iterationId = firstParam(params.donem) || null;
  const rawPeriod = firstParam(params.degerlendirme);
  const periodId = rawPeriod && UUID_PATTERN.test(rawPeriod) ? rawPeriod : null;
  const rawType = firstParam(params.tur);
  const typeFilter: ReceivedTypeFilter = isRelation(rawType) ? rawType : "all";
  const rawContent = firstParam(params.icerik);
  const contentFilter: ReceivedContentFilter =
    rawContent === "scores" || rawContent === "comments" ? rawContent : "all";

  return {
    iterationId,
    periodId,
    typeFilter,
    contentFilter,
  };
}

export function buildReceivedEvaluationsHref(
  params: Partial<ReceivedEvaluationsParams>,
): string {
  const qs = new URLSearchParams();
  if (params.iterationId) qs.set("donem", params.iterationId);
  if (params.periodId) qs.set("degerlendirme", params.periodId);
  if (params.typeFilter && params.typeFilter !== "all") qs.set("tur", params.typeFilter);
  if (params.contentFilter && params.contentFilter !== "all") {
    qs.set("icerik", params.contentFilter);
  }
  const serialized = qs.toString();
  return serialized ? `/geri-bildirimler?${serialized}` : "/geri-bildirimler";
}

function selfTaskLabel(status: DbAssignmentStatus): string {
  if (status === "completed") return "Gönderdiğimi gör";
  if (status === "draft") return "Taslağa devam et";
  return "Öz değerlendirmeyi doldur";
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, value) => acc + value, 0);
  return Math.round((sum / values.length) * 100) / 100;
}

function isPeerHidden(
  results: readonly RawMyResultRow[],
  scores: readonly RawMyScoreRow[],
): boolean {
  if (scores.some((row) => row.evaluationType == null && row.hidden)) return true;
  if (scores.some((row) => row.evaluationType === "teammate" && row.hidden)) return true;
  return results.some(
    (row) =>
      row.raterType === "teammate" &&
      (row.hiddenByThreshold ||
        (row.raterCount !== null && row.raterCount < MIN_PEER_RATERS)),
  );
}

/**
 * Computes sanitized, strictly anonymous received evaluations for a single
 * published period. All hidden peer values, peer comments, and back-calculable
 * combined scores are removed before returning.
 */
export function buildReceivedPeriodContent(input: {
  periodId: string;
  results: readonly RawMyResultRow[];
  scores: readonly RawMyScoreRow[];
  comments: readonly RawMyCommentRow[];
  weights: readonly RawMyWeightRow[];
  scoreLevels: readonly ScoreLevel[];
  competencies: readonly RawCompetencyRow[];
  typeFilter: ReceivedTypeFilter;
}): Pick<
  ReceivedEvaluationsData,
  | "hasResults"
  | "peerHidden"
  | "overall"
  | "level"
  | "relationCards"
  | "competencies"
  | "selectedTypeScore"
  | "selectedTypeCompetencies"
  | "comments"
> {
  const peerHidden = isPeerHidden(input.results, input.scores);
  const compNames = new Map(input.competencies.map((c) => [c.id, c.name]));

  const scoreByType = new Map<string, number>();
  for (const row of input.scores) {
    if (
      row.evaluationType &&
      !row.hidden &&
      typeof row.score === "number" &&
      Number.isFinite(row.score)
    ) {
      if (row.evaluationType === "teammate" && peerHidden) continue;
      scoreByType.set(row.evaluationType, Math.round(row.score * 100) / 100);
    }
  }

  const resultsByRelation = new Map<Relation, number[]>();
  const byCompetency = new Map<
    string,
    { byRelation: Map<Relation, number[]>; peerHidden: boolean }
  >();

  for (const row of input.results) {
    if (!isRelation(row.raterType)) continue;
    const isRowPeerHidden =
      row.raterType === "teammate" &&
      (peerHidden ||
        row.hiddenByThreshold ||
        (row.raterCount !== null && row.raterCount < MIN_PEER_RATERS));

    if (row.competencyId) {
      const entry = byCompetency.get(row.competencyId) ?? {
        byRelation: new Map<Relation, number[]>(),
        peerHidden: false,
      };
      if (isRowPeerHidden) {
        entry.peerHidden = true;
      } else if (
        !row.hiddenByThreshold &&
        typeof row.avgScore === "number" &&
        Number.isFinite(row.avgScore)
      ) {
        const list = entry.byRelation.get(row.raterType) ?? [];
        list.push(row.avgScore);
        entry.byRelation.set(row.raterType, list);
      }
      byCompetency.set(row.competencyId, entry);
    }

    if (
      !isRowPeerHidden &&
      !row.hiddenByThreshold &&
      typeof row.avgScore === "number" &&
      Number.isFinite(row.avgScore)
    ) {
      const list = resultsByRelation.get(row.raterType) ?? [];
      list.push(row.avgScore);
      resultsByRelation.set(row.raterType, list);
    }
  }

  const relationCards: ReceivedRelationCard[] = RELATIONS.map((relation) => {
    const meta = RECEIVED_TYPE_META[relation];
    if (relation === "teammate" && peerHidden) {
      return {
        relation,
        label: meta.label,
        subtitle: meta.cardSubtitle,
        status: "hidden" as const,
        score: null,
      };
    }
    const val = scoreByType.get(relation) ?? mean(resultsByRelation.get(relation) ?? []);
    return val !== null
      ? {
          relation,
          label: meta.label,
          subtitle: meta.cardSubtitle,
          status: "scored" as const,
          score: val,
        }
      : {
          relation,
          label: meta.label,
          subtitle: meta.cardSubtitle,
          status: "empty" as const,
          score: null,
        };
  });

  // Overall score: hidden whenever peer is hidden so peer score cannot be inferred!
  let overall: ReceivedOverallScore = { status: "empty" };
  if (peerHidden) {
    overall = { status: "hidden" };
  } else {
    const overallRow = input.scores.find((row) => row.evaluationType == null);
    if (overallRow && !overallRow.hidden && typeof overallRow.score === "number" && Number.isFinite(overallRow.score)) {
      overall = { status: "scored", score: Math.round(overallRow.score * 100) / 100 };
    } else {
      const fallback = mean(
        relationCards
          .filter((c) => c.status === "scored" && c.score !== null)
          .map((c) => c.score as number),
      );
      if (fallback !== null) overall = { status: "scored", score: fallback };
    }
  }

  const generalLevels = input.scoreLevels
    .filter((level) => level.raterType === null)
    .toSorted((a, b) => a.minScore - b.minScore || a.maxScore - b.maxScore);
  const matchedLevelId =
    overall.status === "scored" ? findScoreLevelId(overall.score, generalLevels) : null;
  const matchedLevelIndex =
    matchedLevelId !== null ? generalLevels.findIndex((l) => l.id === matchedLevelId) : -1;
  const level: ReceivedLevelInfo | null =
    matchedLevelIndex !== -1
      ? {
          ordinal: matchedLevelIndex + 1,
          label: generalLevels[matchedLevelIndex].label,
        }
      : null;

  const weightByType = new Map<string, number>();
  for (const row of input.weights) {
    if (row.weight > 0) weightByType.set(row.evaluationType, row.weight);
  }

  const competencies: ReceivedCompetencyScore[] = [];
  for (const [competencyId, entry] of byCompetency) {
    const competencyName = compNames.get(competencyId) ?? "Yetkinlik";
    // Defense in depth: mask combined competency score whenever peer is hidden.
    if (entry.peerHidden || peerHidden) {
      competencies.push({
        competencyId,
        competencyName,
        score: null,
        hidden: entry.peerHidden,
      });
      continue;
    }

    let weightedSum = 0;
    let weightTotal = 0;
    const fallbackValues: number[] = [];
    for (const [relation, values] of entry.byRelation) {
      const avg = mean(values);
      if (avg === null) continue;
      fallbackValues.push(avg);
      const w = weightByType.get(relation);
      if (w !== undefined && w > 0) {
        weightedSum += avg * w;
        weightTotal += w;
      }
    }
    const score =
      weightTotal > 0
        ? Math.round((weightedSum / weightTotal) * 100) / 100
        : mean(fallbackValues);
    competencies.push({ competencyId, competencyName, score, hidden: false });
  }
  competencies.sort((a, b) => a.competencyName.localeCompare(b.competencyName, "tr"));

  // Single-relation breakdown
  let selectedTypeScore: ReceivedOverallScore = overall;
  let selectedTypeCompetencies: ReceivedCompetencyScore[] = competencies;
  if (input.typeFilter !== "all") {
    const targetRelation = input.typeFilter;
    const card = relationCards.find((c) => c.relation === targetRelation);
    selectedTypeScore =
      card?.status === "hidden"
        ? { status: "hidden" }
        : card?.status === "scored" && card.score !== null
          ? { status: "scored", score: card.score }
          : { status: "empty" };

    selectedTypeCompetencies = [];
    for (const [competencyId, entry] of byCompetency) {
      const competencyName = compNames.get(competencyId) ?? "Yetkinlik";
      if (targetRelation === "teammate" && (peerHidden || entry.peerHidden)) {
        selectedTypeCompetencies.push({
          competencyId,
          competencyName,
          score: null,
          hidden: true,
        });
        continue;
      }
      const avg = mean(entry.byRelation.get(targetRelation) ?? []);
      if (avg !== null) {
        selectedTypeCompetencies.push({
          competencyId,
          competencyName,
          score: avg,
          hidden: false,
        });
      }
    }
    selectedTypeCompetencies.sort((a, b) =>
      a.competencyName.localeCompare(b.competencyName, "tr"),
    );
  }

  // Comments: strip ALL peer comments when peerHidden; shuffle peer comments; never keep raterId/name!
  const peerCommentsRaw: ReceivedCommentItem[] = [];
  const otherComments: ReceivedCommentItem[] = [];

  for (const row of input.comments) {
    if (!isRelation(row.raterType)) continue;
    if (input.typeFilter !== "all" && row.raterType !== input.typeFilter) continue;
    if (row.raterType === "teammate" && peerHidden) continue;

    const cleanTexts = row.texts
      .map((text) => text.trim())
      .filter((text) => text.length > 0);
    if (cleanTexts.length === 0) continue;

    const competencyName =
      row.competencyName ??
      (row.competencyId ? (compNames.get(row.competencyId) ?? null) : null);

    const orderedTexts =
      row.raterType === "teammate"
        ? shuffleComments(cleanTexts, `${input.periodId}:${row.competencyId ?? ""}`)
        : cleanTexts;

    for (const text of orderedTexts) {
      const item: ReceivedCommentItem = {
        relation: row.raterType,
        sourceLabel: RECEIVED_TYPE_META[row.raterType].sourceLabel,
        competencyName,
        text,
      };
      if (row.raterType === "teammate") {
        peerCommentsRaw.push(item);
      } else {
        otherComments.push(item);
      }
    }
  }

  const hasResults = input.results.length > 0;
  // STRICT ANONYMITY: Hide ALL comments when there are no participant_results rows
  // or when the peer threshold is not met.
  const comments: ReceivedCommentItem[] =
    !hasResults || peerHidden ? [] : [...peerCommentsRaw, ...otherComments];

  return {
    hasResults,
    peerHidden,
    overall,
    level,
    relationCards,
    competencies,
    selectedTypeScore,
    selectedTypeCompetencies,
    comments,
  };
}

export async function loadReceivedEvaluations(
  params: ReceivedEvaluationsParams,
  deps: LoadReceivedEvaluationsDeps,
): Promise<ActionResult<ReceivedEvaluationsData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const now = deps.now?.() ?? new Date();
    const today = istanbulDay(now);

    const [rawIterations, allPeriods] = await Promise.all([
      deps.fetchIterations(),
      deps.fetchVisiblePeriods(auth.userId),
    ]);

    const iterations: ReceivedIterationOption[] = [...rawIterations]
      .sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1))
      .map((item) => ({ id: String(item.id), name: item.name }));

    const selectedIteration = resolveSelectedIteration(
      rawIterations,
      params.iterationId,
      today,
    );
    const selectedIterationId = selectedIteration ? String(selectedIteration.id) : null;

    const scopedPeriods = selectedIteration
      ? allPeriods.filter(
          (p) => p.iterationId === null || p.iterationId === selectedIteration.id,
        )
      : allPeriods;

    const requestedMatch = params.periodId
      ? scopedPeriods.find((p) => p.id.toLowerCase() === params.periodId!.toLowerCase())
      : null;
    const newestPublished = scopedPeriods.find((p) => p.resultStatus === "published");
    const selectedPeriod = requestedMatch ?? newestPublished ?? scopedPeriods[0] ?? null;

    if (!selectedPeriod) {
      return {
        ok: true,
        data: {
          iterations,
          selectedIterationId,
          periods: scopedPeriods,
          selectedPeriod: null,
          params,
          selfTask: null,
          isPublished: false,
          hasResults: false,
          peerHidden: false,
          overall: { status: "empty" },
          level: null,
          relationCards: [],
          competencies: [],
          selectedTypeScore: { status: "empty" },
          selectedTypeCompetencies: [],
          comments: [],
        },
      };
    }

    const rawSelfTask =
      selectedPeriod.status === "active"
        ? await deps.fetchSelfTask(auth.userId, selectedPeriod.id)
        : null;
    const selfTask: ReceivedSelfTask | null = rawSelfTask
      ? {
          assignmentId: rawSelfTask.id,
          status: rawSelfTask.status,
          label: selfTaskLabel(rawSelfTask.status),
          href: `/degerlendirmeler/${encodeURIComponent(rawSelfTask.id)}`,
        }
      : null;

    // STRICT ANONYMITY: Never fetch scores/results/comments for an unpublished period.
    if (selectedPeriod.resultStatus !== "published") {
      return {
        ok: true,
        data: {
          iterations,
          selectedIterationId,
          periods: scopedPeriods,
          selectedPeriod,
          params,
          selfTask,
          isPublished: false,
          hasResults: false,
          peerHidden: false,
          overall: { status: "empty" },
          level: null,
          relationCards: [],
          competencies: [],
          selectedTypeScore: { status: "empty" },
          selectedTypeCompetencies: [],
          comments: [],
        },
      };
    }

    const [results, scores, comments, weights, scoreLevels] = await Promise.all([
      deps.fetchMyResults(selectedPeriod.id),
      deps.fetchMyScores(selectedPeriod.id),
      deps.fetchMyComments(selectedPeriod.id),
      deps.fetchMyWeights(selectedPeriod.id),
      deps.fetchScoreLevels(selectedPeriod.id),
    ]);

    const competencyIds = [
      ...new Set(
        results
          .map((row) => row.competencyId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const competencies =
      competencyIds.length > 0 ? await deps.fetchCompetencies(competencyIds) : [];

    const content = buildReceivedPeriodContent({
      periodId: selectedPeriod.id,
      results,
      scores,
      comments,
      weights,
      scoreLevels,
      competencies,
      typeFilter: params.typeFilter,
    });

    return {
      ok: true,
      data: {
        iterations,
        selectedIterationId,
        periods: scopedPeriods,
        selectedPeriod,
        params,
        selfTask,
        isPublished: true,
        ...content,
      },
    };
  } catch (error) {
    console.error("Failed to load received evaluations", error);
    return {
      ok: false,
      message: "Değerlendirmeler yüklenemedi. Lütfen tekrar deneyin.",
    };
  }
}
