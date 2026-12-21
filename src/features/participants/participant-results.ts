// Pure calculation, anonymity masking, and loading logic for /katilimcilar/[participantId].
// No Supabase or Next.js imports.

import {
  formatScore,
  RELATIONS,
  type Relation,
} from "@/features/results/calculate-results";
import type {
  MyCompetencyQuestionDetails,
  MyQuestionCell,
} from "@/features/results/my-period-scores";
import {
  findScoreLevelId,
  type ScoreLevel,
} from "@/features/results/score-levels";
import type { ActionResult } from "@/lib/action-result";
import type { RaterType } from "@/lib/rater-types";

import { initialsOf, type DirectoryFilters } from "./directory";

export type ParticipantDetailTab = "sprint" | "bagimsiz";
export type ParticipantSprintSubTab = "ozet" | "ayrinti";

export type ParticipantDetailSearchParams = {
  donem?: string | string[];
  sprint?: string | string[];
  ara?: string | string[];
  period?: string | string[];
  gorunum?: string | string[];
  sekme?: string | string[];
  grup?: string | string[];
};

export type ParticipantDetailParams = {
  directoryFilters: DirectoryFilters;
  requestedPeriodId: string | null;
  viewTab: ParticipantDetailTab;
  subTab: ParticipantSprintSubTab;
  inventoryGroup: string | null;
};

export type ParticipantSprintPeriodOption = {
  id: string;
  title: string;
  sprintName: string | null;
  teamName: string | null;
  resultStatus: "pending" | "approved" | "published";
  startsAt: string;
  publishedAt: string | null;
};

export type RawParticipantResultRow = {
  competencyId: string | null;
  raterType: RaterType | null;
  avgScore: number | null;
  hiddenByThreshold: boolean;
  levelId: string | null;
};

export type RawParticipantTypeScoreRow = {
  evaluationType: string;
  score: number | null;
};

export type RawPeriodTypeWeightRow = {
  evaluationType: string;
  weight: number;
};

export type RawCompetencyRow = {
  id: string;
  name: string;
};

export type RawParticipantAssignmentRow = {
  id: string;
  raterType: RaterType;
};

export type RawParticipantResponseRow = {
  assignmentId: string;
  periodQuestionId: string;
  score: number | null;
  cannotEvaluate: boolean;
};

export type RawParticipantQuestionRow = {
  id: string;
  competencyId: string | null;
  body: string;
  position: number;
};

export type ParticipantRelationCard = {
  relation: Relation;
  label: string;
  subtitle: string;
  status: "scored" | "hidden" | "empty";
  score: number | null;
};

export type ParticipantCompetencyBar = {
  competencyId: string;
  competencyName: string;
  score: number | null;
  hidden: boolean;
};

export type ParticipantOverallScore =
  | { status: "scored"; score: number }
  | { status: "hidden" }
  | { status: "empty" };

export type ParticipantLevelBandItem = {
  id: string;
  shortCode: string;
  label: string;
  minScore: number;
  maxScore: number;
  isCurrent: boolean;
};

export type ParticipantLevelInfo = {
  ordinal: number | null;
  label: string;
  rangeLabel: string;
  minScore: number;
  maxScore: number;
};

export type ParticipantSprintResultsData = {
  participant: {
    id: string;
    fullName: string;
    initials: string;
  };
  periods: ParticipantSprintPeriodOption[];
  selectedPeriod: ParticipantSprintPeriodOption | null;
  isPublished: boolean;
  overall: ParticipantOverallScore;
  level: ParticipantLevelInfo | null;
  levelBand: ParticipantLevelBandItem[];
  relationCards: ParticipantRelationCard[];
  competencies: ParticipantCompetencyBar[];
  questionDetails: MyCompetencyQuestionDetails[];
};

export type ParticipantResultsLoadResult =
  | { ok: true; data: ParticipantSprintResultsData }
  | { ok: false; notFound?: boolean; message: string };

export type LoadParticipantSprintResultsDeps = {
  authorize: () => Promise<
    | { ok: true; role: "program_ekibi" | "direktor" }
    | { ok: false; message: string }
  >;
  fetchUser: (
    participantId: string,
  ) => Promise<{ id: string; name: string; surname: string } | null>;
  fetchSprintPeriodsForParticipant: (
    participantId: string,
    role: "program_ekibi" | "direktor",
  ) => Promise<ParticipantSprintPeriodOption[]>;
  fetchParticipantResults: (
    periodId: string,
    participantId: string,
  ) => Promise<RawParticipantResultRow[]>;
  fetchParticipantTypeScores: (
    periodId: string,
    participantId: string,
  ) => Promise<RawParticipantTypeScoreRow[]>;
  fetchScoreLevels: (periodId: string) => Promise<ScoreLevel[]>;
  fetchCompetencies: (ids: readonly string[]) => Promise<RawCompetencyRow[]>;
  fetchTypeWeights: (periodId: string) => Promise<RawPeriodTypeWeightRow[]>;
  fetchQuestionScoreSources: (
    periodId: string,
    participantId: string,
    role: "program_ekibi" | "direktor",
  ) => Promise<{
    assignments: RawParticipantAssignmentRow[];
    responses: RawParticipantResponseRow[];
    questions: RawParticipantQuestionRow[];
  }>;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const RELATION_CARD_META: Record<
  Relation,
  { label: string; subtitle: string }
> = {
  self: { label: "Öz", subtitle: "Kendisi" },
  teammate: { label: "Akran", subtitle: "Ekip arkadaşları, anonim" },
  mentor: { label: "Mentor", subtitle: "Ekip mentoru" },
  program_team: { label: "Yürütücü", subtitle: "Program yürütücüsü" },
};

const PEER_MIN_RATERS = 3;

function firstParam(raw?: string | string[]): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim() : "";
}

export function parseParticipantDetailParams(
  params: ParticipantDetailSearchParams,
): ParticipantDetailParams {
  const iterationId = firstParam(params.donem) || null;
  const sprintRaw = firstParam(params.sprint);
  const sprintId = sprintRaw && sprintRaw !== "all" ? sprintRaw : null;
  const query = firstParam(params.ara);
  const requestedPeriodId = firstParam(params.period) || null;
  const viewTab: ParticipantDetailTab =
    firstParam(params.gorunum) === "bagimsiz" ? "bagimsiz" : "sprint";
  const subTab: ParticipantSprintSubTab =
    firstParam(params.sekme) === "ayrinti" ? "ayrinti" : "ozet";
  const inventoryGroup = firstParam(params.grup) || null;

  return {
    directoryFilters: { iterationId, sprintId, query },
    requestedPeriodId,
    viewTab,
    subTab,
    inventoryGroup,
  };
}

/** Builds a link inside /katilimcilar/[participantId] preserving directory filters. */
export function buildParticipantPageHref(
  participantId: string,
  opts: {
    directoryFilters: DirectoryFilters;
    viewTab?: ParticipantDetailTab;
    periodId?: string | null;
    subTab?: ParticipantSprintSubTab;
    inventoryGroup?: string | null;
  },
): string {
  const qs = new URLSearchParams();
  if (opts.directoryFilters.iterationId) {
    qs.set("donem", opts.directoryFilters.iterationId);
  }
  if (opts.directoryFilters.sprintId) {
    qs.set("sprint", opts.directoryFilters.sprintId);
  }
  if (opts.directoryFilters.query) {
    qs.set("ara", opts.directoryFilters.query);
  }
  if (opts.viewTab === "bagimsiz") {
    qs.set("gorunum", "bagimsiz");
    if (opts.inventoryGroup) qs.set("grup", opts.inventoryGroup);
  } else {
    if (opts.periodId) qs.set("period", opts.periodId);
    if (opts.subTab === "ayrinti") qs.set("sekme", "ayrinti");
  }
  const serialized = qs.toString();
  const base = `/katilimcilar/${encodeURIComponent(participantId)}`;
  return serialized ? `${base}?${serialized}` : base;
}

/** Picks requested period if present, else newest published, else newest overall. */
export function selectDefaultSprintPeriod(
  periods: readonly ParticipantSprintPeriodOption[],
  requestedPeriodId: string | null,
): ParticipantSprintPeriodOption | null {
  if (periods.length === 0) return null;
  if (requestedPeriodId) {
    const match = periods.find((period) => period.id === requestedPeriodId);
    if (match) return match;
  }

  const byNewest = (
    a: ParticipantSprintPeriodOption,
    b: ParticipantSprintPeriodOption,
  ) => Date.parse(b.startsAt) - Date.parse(a.startsAt);

  const published = periods
    .filter((period) => period.resultStatus === "published")
    .toSorted(byNewest);
  if (published.length > 0) return published[0];

  return periods.toSorted(byNewest)[0] ?? null;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round((total / values.length) * 100) / 100;
}

function isRelation(value: string | null): value is Relation {
  return value !== null && (RELATIONS as readonly string[]).includes(value);
}

function formatRangeLabel(
  minScore: number,
  maxScore: number,
  isTop: boolean,
): string {
  const op = isTop ? "≤" : "<";
  return `${formatScore(minScore)} ≤ x ${op} ${formatScore(maxScore)}`;
}

/** Builds S1..SN level band and current level highlight from general score_levels. */
export function buildLevelBandAndInfo(
  overall: ParticipantOverallScore,
  allLevels: readonly ScoreLevel[],
): { level: ParticipantLevelInfo | null; levelBand: ParticipantLevelBandItem[] } {
  const general = allLevels
    .filter((level) => level.raterType === null)
    .toSorted((a, b) => a.minScore - b.minScore || a.maxScore - b.maxScore);

  const matchedId =
    overall.status === "scored" ? findScoreLevelId(overall.score, general) : null;

  const levelBand: ParticipantLevelBandItem[] = general.map((item, index) => ({
    id: item.id,
    shortCode: `S${index + 1}`,
    label: item.label,
    minScore: item.minScore,
    maxScore: item.maxScore,
    isCurrent: item.id === matchedId,
  }));

  const matchedIndex =
    matchedId !== null ? general.findIndex((item) => item.id === matchedId) : -1;
  if (matchedIndex === -1) {
    return { level: null, levelBand };
  }

  const matched = general[matchedIndex];
  const isTop = matchedIndex === general.length - 1;
  return {
    level: {
      ordinal: matchedIndex + 1,
      label: matched.label,
      rangeLabel: formatRangeLabel(matched.minScore, matched.maxScore, isTop),
      minScore: matched.minScore,
      maxScore: matched.maxScore,
    },
    levelBand,
  };
}

/** Computes marker percentage (0–100) along the S1..SN level band for a score. */
export function levelBandMarkerPercent(
  score: number,
  levelBand: readonly ParticipantLevelBandItem[],
): number {
  const min = levelBand.length > 0 ? levelBand[0].minScore : 1;
  const max =
    levelBand.length > 0 ? levelBand[levelBand.length - 1].maxScore : 5;
  if (max <= min) return 0;
  const ratio = ((score - min) / (max - min)) * 100;
  return Math.max(0, Math.min(100, ratio));
}

/**
 * Builds the 4 relation score cards (Öz, Akran, Mentor, Yürütücü) while strictly
 * stripping rater identities and hiding any peer score flagged hidden_by_threshold.
 */
export function buildRelationCards(
  results: readonly RawParticipantResultRow[],
  typeScores: readonly RawParticipantTypeScoreRow[],
  peerHidden: boolean,
): ParticipantRelationCard[] {
  const typeScoreMap = new Map<string, number>();
  for (const row of typeScores) {
    if (typeof row.score === "number" && Number.isFinite(row.score)) {
      typeScoreMap.set(row.evaluationType, row.score);
    }
  }

  const scoresByRelation = new Map<Relation, number[]>();
  for (const row of results) {
    if (!isRelation(row.raterType)) continue;
    if (row.hiddenByThreshold) continue;
    if (typeof row.avgScore !== "number" || !Number.isFinite(row.avgScore)) continue;
    const list = scoresByRelation.get(row.raterType) ?? [];
    list.push(row.avgScore);
    scoresByRelation.set(row.raterType, list);
  }

  return RELATIONS.map((relation) => {
    const meta = RELATION_CARD_META[relation];
    if (relation === "teammate" && peerHidden) {
      return {
        relation,
        label: meta.label,
        subtitle: meta.subtitle,
        status: "hidden" as const,
        score: null,
      };
    }

    const fromTypeScore = typeScoreMap.get(relation);
    const fromResults = mean(scoresByRelation.get(relation) ?? []);
    const score = fromTypeScore ?? fromResults;

    if (score === null) {
      return {
        relation,
        label: meta.label,
        subtitle: meta.subtitle,
        status: "empty" as const,
        score: null,
      };
    }

    return {
      relation,
      label: meta.label,
      subtitle: meta.subtitle,
      status: "scored" as const,
      score: Math.round(score * 100) / 100,
    };
  });
}

/**
 * Computes weighted personal competency scores from participant_results and
 * period_type_weights. Never leaks hidden peer scores.
 */
export function buildCompetencyBars(
  results: readonly RawParticipantResultRow[],
  competencies: readonly RawCompetencyRow[],
  weights: readonly RawPeriodTypeWeightRow[],
): ParticipantCompetencyBar[] {
  const nameById = new Map(competencies.map((item) => [item.id, item.name]));
  const weightByType = new Map<string, number>();
  for (const row of weights) {
    if (row.weight > 0) weightByType.set(row.evaluationType, row.weight);
  }

  const byCompetency = new Map<
    string,
    { byRelation: Map<Relation, number[]>; peerHidden: boolean }
  >();

  for (const row of results) {
    if (!row.competencyId || !isRelation(row.raterType)) continue;
    const entry = byCompetency.get(row.competencyId) ?? {
      byRelation: new Map<Relation, number[]>(),
      peerHidden: false,
    };
    if (row.raterType === "teammate" && row.hiddenByThreshold) {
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

  const bars: ParticipantCompetencyBar[] = [];
  for (const [competencyId, entry] of byCompetency) {
    // If peer is hidden for this competency, we cannot safely expose a combined
    // weighted number that lets a viewer infer the peer score.
    if (entry.peerHidden) {
      bars.push({
        competencyId,
        competencyName: nameById.get(competencyId) ?? "Yetkinlik",
        score: null,
        hidden: true,
      });
      continue;
    }

    let weightedSum = 0;
    let weightTotal = 0;
    const fallbackValues: number[] = [];

    for (const [relation, values] of entry.byRelation) {
      const relationAvg = mean(values);
      if (relationAvg === null) continue;
      fallbackValues.push(relationAvg);
      const w = weightByType.get(relation);
      if (w !== undefined && w > 0) {
        weightedSum += relationAvg * w;
        weightTotal += w;
      }
    }

    const score =
      weightTotal > 0
        ? Math.round((weightedSum / weightTotal) * 100) / 100
        : mean(fallbackValues);

    bars.push({
      competencyId,
      competencyName: nameById.get(competencyId) ?? "Yetkinlik",
      score,
      hidden: false,
    });
  }

  bars.sort((a, b) => a.competencyName.localeCompare(b.competencyName, "tr"));
  return bars;
}

/**
 * Computes overall 360° score using period type weights (or stored combined row),
 * hiding the score whenever peer results are masked by hidden_by_threshold.
 */
export function buildParticipantOverallScore(
  results: readonly RawParticipantResultRow[],
  typeScores: readonly RawParticipantTypeScoreRow[],
  weights: readonly RawPeriodTypeWeightRow[],
  peerHidden: boolean,
): ParticipantOverallScore {
  if (peerHidden) return { status: "hidden" };

  const weightByType = new Map<string, number>();
  for (const row of weights) {
    if (row.weight > 0) weightByType.set(row.evaluationType, row.weight);
  }

  let weightedSum = 0;
  let weightTotal = 0;
  for (const row of typeScores) {
    if (typeof row.score !== "number" || !Number.isFinite(row.score)) continue;
    const w = weightByType.get(row.evaluationType);
    if (w !== undefined && w > 0) {
      weightedSum += row.score * w;
      weightTotal += w;
    }
  }
  if (weightTotal > 0) {
    return {
      status: "scored",
      score: Math.round((weightedSum / weightTotal) * 100) / 100,
    };
  }

  const combined = results.find(
    (row) =>
      row.competencyId === null &&
      row.raterType === null &&
      !row.hiddenByThreshold &&
      typeof row.avgScore === "number" &&
      Number.isFinite(row.avgScore),
  );
  if (combined && combined.avgScore !== null) {
    return { status: "scored", score: Math.round(combined.avgScore * 100) / 100 };
  }

  const fallback = mean(
    results
      .filter(
        (row) =>
          !row.hiddenByThreshold &&
          typeof row.avgScore === "number" &&
          Number.isFinite(row.avgScore),
      )
      .map((row) => row.avgScore as number),
  );
  return fallback !== null ? { status: "scored", score: fallback } : { status: "empty" };
}

/**
 * Pure equivalent of deg360.get_my_question_scores for authorized viewers.
 * Enforces the 3-distinct-assignment anonymity rule for teammate and strips all
 * rater IDs/names from the output.
 */
export function buildQuestionDetailsFromResponses(input: {
  assignments: readonly RawParticipantAssignmentRow[];
  responses: readonly RawParticipantResponseRow[];
  questions: readonly RawParticipantQuestionRow[];
  hiddenCompetencyIds: ReadonlySet<string>;
}): MyCompetencyQuestionDetails[] {
  const assignmentRelation = new Map<string, Relation>();
  for (const a of input.assignments) {
    if (isRelation(a.raterType)) {
      assignmentRelation.set(a.id, a.raterType);
    }
  }

  const questionById = new Map(input.questions.map((q) => [q.id, q]));
  type CellAcc = { scores: number[]; assignmentIds: Set<string> };
  const grouped = new Map<string, Map<string, Map<Relation, CellAcc>>>();

  for (const response of input.responses) {
    if (
      response.cannotEvaluate ||
      typeof response.score !== "number" ||
      !Number.isFinite(response.score)
    ) {
      continue;
    }
    const relation = assignmentRelation.get(response.assignmentId);
    const question = questionById.get(response.periodQuestionId);
    if (!relation || !question || !question.competencyId) continue;

    let compMap = grouped.get(question.competencyId);
    if (!compMap) {
      compMap = new Map();
      grouped.set(question.competencyId, compMap);
    }
    let qMap = compMap.get(question.id);
    if (!qMap) {
      qMap = new Map();
      compMap.set(question.id, qMap);
    }
    const acc = qMap.get(relation) ?? {
      scores: [],
      assignmentIds: new Set<string>(),
    };
    acc.scores.push(response.score);
    acc.assignmentIds.add(response.assignmentId);
    qMap.set(relation, acc);
  }

  const hiddenCompetencies = new Set<string>(input.hiddenCompetencyIds);
  for (const [competencyId, compMap] of grouped) {
    for (const qMap of compMap.values()) {
      const peerAcc = qMap.get("teammate");
      if (peerAcc && peerAcc.assignmentIds.size < PEER_MIN_RATERS) {
        hiddenCompetencies.add(competencyId);
      }
    }
  }

  return [...grouped.entries()].map(([competencyId, compMap]) => ({
    competencyId,
    questions: [...compMap.entries()]
      .map(([questionId, qMap]) => {
        const meta = questionById.get(questionId)!;
        const cells: MyQuestionCell[] = RELATIONS.map((relation) => {
          const acc = qMap.get(relation);
          if (!acc || acc.scores.length === 0) {
            return { relation, status: "no_evaluation" };
          }
          if (
            relation === "teammate" &&
            (hiddenCompetencies.has(competencyId) ||
              acc.assignmentIds.size < PEER_MIN_RATERS)
          ) {
            return { relation, status: "hidden" };
          }
          const avg = mean(acc.scores);
          return avg !== null
            ? { relation, status: "scored", score: avg }
            : { relation, status: "no_evaluation" };
        });
        return {
          questionId,
          position: meta.position,
          text: meta.body,
          cells,
        };
      })
      .toSorted(
        (a, b) => a.position - b.position || a.questionId.localeCompare(b.questionId),
      ),
  }));
}

/** Loads one participant's sprint results (or unpublished state) with strict anonymity. */
export async function loadParticipantSprintResults(
  participantId: string,
  params: ParticipantDetailParams,
  deps: LoadParticipantSprintResultsDeps,
): Promise<ParticipantResultsLoadResult> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    if (!UUID_PATTERN.test(participantId)) {
      return { ok: false, notFound: true, message: "Katılımcı bulunamadı." };
    }

    const [user, periods] = await Promise.all([
      deps.fetchUser(participantId),
      deps.fetchSprintPeriodsForParticipant(participantId, auth.role),
    ]);

    if (!user) {
      return { ok: false, notFound: true, message: "Katılımcı bulunamadı." };
    }

    const fullName = `${user.name} ${user.surname}`.trim() || "Katılımcı";
    const participant = {
      id: user.id,
      fullName,
      initials: initialsOf(fullName),
    };

    const selectedPeriod = selectDefaultSprintPeriod(
      periods,
      params.requestedPeriodId,
    );

    if (!selectedPeriod || selectedPeriod.resultStatus !== "published") {
      return {
        ok: true,
        data: {
          participant,
          periods,
          selectedPeriod,
          isPublished: false,
          overall: { status: "empty" },
          level: null,
          levelBand: [],
          relationCards: [],
          competencies: [],
          questionDetails: [],
        },
      };
    }

    const [results, typeScores, scoreLevels, weights, questionSources] =
      await Promise.all([
        deps.fetchParticipantResults(selectedPeriod.id, participantId),
        deps.fetchParticipantTypeScores(selectedPeriod.id, participantId),
        deps.fetchScoreLevels(selectedPeriod.id),
        deps.fetchTypeWeights(selectedPeriod.id),
        deps.fetchQuestionScoreSources(
          selectedPeriod.id,
          participantId,
          auth.role,
        ),
      ]);

    const competencyIds = [
      ...new Set([
        ...results
          .map((row) => row.competencyId)
          .filter((id): id is string => id !== null),
        ...questionSources.questions
          .map((q) => q.competencyId)
          .filter((id): id is string => id !== null),
      ]),
    ];
    const competenciesRaw =
      competencyIds.length > 0
        ? await deps.fetchCompetencies(competencyIds)
        : [];

    const peerHidden = results.some(
      (row) => row.raterType === "teammate" && row.hiddenByThreshold,
    );
    const hiddenCompetencyIds = new Set(
      results
        .filter(
          (row) =>
            row.raterType === "teammate" &&
            row.hiddenByThreshold &&
            row.competencyId !== null,
        )
        .map((row) => row.competencyId as string),
    );

    const overall = buildParticipantOverallScore(
      results,
      typeScores,
      weights,
      peerHidden,
    );
    const { level, levelBand } = buildLevelBandAndInfo(overall, scoreLevels);
    const relationCards = buildRelationCards(results, typeScores, peerHidden);
    const competencies = buildCompetencyBars(results, competenciesRaw, weights);
    const questionDetails = buildQuestionDetailsFromResponses({
      assignments: questionSources.assignments,
      responses: questionSources.responses,
      questions: questionSources.questions,
      hiddenCompetencyIds,
    });

    return {
      ok: true,
      data: {
        participant,
        periods,
        selectedPeriod,
        isPublished: true,
        overall,
        level,
        levelBand,
        relationCards,
        competencies,
        questionDetails,
      },
    };
  } catch (error) {
    console.error("Failed to load participant sprint results", error);
    return {
      ok: false,
      message: "Katılımcı sonuçları yüklenemedi. Lütfen tekrar deneyin.",
    };
  }
}

export type ParticipantResultActionResult = ActionResult<ParticipantSprintResultsData>;
