// Pure calculation, anonymity masking, and loading logic for /katilimcilar/[participantId].
// Handles both "Sprint sonuçları" and "Sprintten bağımsız" tabs with a single unified layout.
// No Supabase or Next.js imports.

import {
  formatScore,
  RELATIONS,
  type Relation,
} from "@/features/results/calculate-results";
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
  ekip?: string | string[];
  ara?: string | string[];
  degerlendirme?: string | string[];
  /** Legacy fallback alias for `degerlendirme`. */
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
};

export type ParticipantPeriodSource =
  | "system"
  | "peer_import"
  | "baseline_inventory"
  | "end_inventory";

export type ParticipantSprintPeriodOption = {
  id: string;
  title: string;
  source: ParticipantPeriodSource;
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

export type RawInventorySectionRow = {
  section: string;
  sectionPosition: number;
  baselinePeriodId: string | null;
  endPeriodId: string | null;
  baselineScore: number | null;
  endScore: number | null;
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

export type ParticipantCompetencyRelationCell =
  | { relation: Relation; status: "scored"; score: number }
  | { relation: Relation; status: "hidden" }
  | { relation: Relation; status: "empty" };

export type ParticipantCompetencyDetailRow = {
  competencyId: string;
  competencyName: string;
  cells: ParticipantCompetencyRelationCell[];
  weightedScore: number | null;
  hidden: boolean;
};

export type ParticipantInventorySectionItem = {
  section: string;
  score: number | null;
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
  viewTab: ParticipantDetailTab;
  /** Whether the selected evaluation is an inventory period without 360 relation scores. */
  isInventory: boolean;
  periods: ParticipantSprintPeriodOption[];
  selectedPeriod: ParticipantSprintPeriodOption | null;
  isPublished: boolean;
  overall: ParticipantOverallScore;
  level: ParticipantLevelInfo | null;
  levelBand: ParticipantLevelBandItem[];
  relationCards: ParticipantRelationCard[];
  competencies: ParticipantCompetencyBar[];
  competencyDetails: ParticipantCompetencyDetailRow[];
  inventorySections: ParticipantInventorySectionItem[];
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
  fetchPeriodsForParticipant: (
    participantId: string,
    role: "program_ekibi" | "direktor",
    scope: ParticipantDetailTab,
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
  fetchInventorySections?: (participantId: string) => Promise<RawInventorySectionRow[]>;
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

export function isInventorySource(source: ParticipantPeriodSource): boolean {
  return source === "baseline_inventory" || source === "end_inventory";
}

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
  const teamRaw = firstParam(params.ekip);
  const teamId = teamRaw && teamRaw !== "all" ? teamRaw : null;
  const query = firstParam(params.ara);
  const requestedRaw = firstParam(params.degerlendirme) || firstParam(params.period);
  // Only accept valid UUIDs for the selected evaluation; invalid values fall back to default.
  const requestedPeriodId =
    requestedRaw && UUID_PATTERN.test(requestedRaw) ? requestedRaw : null;
  const viewTab: ParticipantDetailTab =
    firstParam(params.gorunum) === "bagimsiz" ? "bagimsiz" : "sprint";
  const subTab: ParticipantSprintSubTab =
    firstParam(params.sekme) === "ayrinti" ? "ayrinti" : "ozet";

  return {
    directoryFilters: { iterationId, sprintId, teamId, query },
    requestedPeriodId,
    viewTab,
    subTab,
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
  },
): string {
  const qs = new URLSearchParams();
  if (opts.directoryFilters.iterationId) {
    qs.set("donem", opts.directoryFilters.iterationId);
  }
  if (opts.directoryFilters.sprintId) {
    qs.set("sprint", opts.directoryFilters.sprintId);
  }
  if (opts.directoryFilters.teamId) {
    qs.set("ekip", opts.directoryFilters.teamId);
  }
  if (opts.directoryFilters.query) {
    qs.set("ara", opts.directoryFilters.query);
  }
  if (opts.viewTab === "bagimsiz") {
    qs.set("gorunum", "bagimsiz");
  }
  if (opts.periodId) {
    qs.set("degerlendirme", opts.periodId);
  }
  if (opts.subTab === "ayrinti") {
    qs.set("sekme", "ayrinti");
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
    const match = periods.find(
      (period) => period.id.toLowerCase() === requestedPeriodId.toLowerCase(),
    );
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
 * Computes weighted personal competency scores and relation breakdown rows from
 * participant_results and period_type_weights. Never leaks hidden peer scores.
 */
export function buildCompetencyDetailsAndBars(
  results: readonly RawParticipantResultRow[],
  competencies: readonly RawCompetencyRow[],
  weights: readonly RawPeriodTypeWeightRow[],
): {
  bars: ParticipantCompetencyBar[];
  details: ParticipantCompetencyDetailRow[];
} {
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

  const details: ParticipantCompetencyDetailRow[] = [];
  for (const [competencyId, entry] of byCompetency) {
    const competencyName = nameById.get(competencyId) ?? "Yetkinlik";
    let weightedSum = 0;
    let weightTotal = 0;
    const fallbackValues: number[] = [];

    const cells: ParticipantCompetencyRelationCell[] = RELATIONS.map((relation) => {
      if (relation === "teammate" && entry.peerHidden) {
        return { relation, status: "hidden" };
      }
      const relationAvg = mean(entry.byRelation.get(relation) ?? []);
      if (relationAvg === null) {
        return { relation, status: "empty" };
      }
      fallbackValues.push(relationAvg);
      const w = weightByType.get(relation);
      if (w !== undefined && w > 0) {
        weightedSum += relationAvg * w;
        weightTotal += w;
      }
      return { relation, status: "scored", score: relationAvg };
    });

    // If peer is hidden for this competency, mask the combined weighted score too
    // so the hidden peer value cannot be inferred from the weighted average.
    const weightedScore = entry.peerHidden
      ? null
      : weightTotal > 0
        ? Math.round((weightedSum / weightTotal) * 100) / 100
        : mean(fallbackValues);

    details.push({
      competencyId,
      competencyName,
      cells,
      weightedScore,
      hidden: entry.peerHidden,
    });
  }

  details.sort((a, b) => a.competencyName.localeCompare(b.competencyName, "tr"));

  const bars: ParticipantCompetencyBar[] = details.map((item) => ({
    competencyId: item.competencyId,
    competencyName: item.competencyName,
    score: item.weightedScore,
    hidden: item.hidden,
  }));

  return { bars, details };
}

/** Convenience wrapper used by unit tests. */
export function buildCompetencyBars(
  results: readonly RawParticipantResultRow[],
  competencies: readonly RawCompetencyRow[],
  weights: readonly RawPeriodTypeWeightRow[],
): ParticipantCompetencyBar[] {
  return buildCompetencyDetailsAndBars(results, competencies, weights).bars;
}

/**
 * Extracts ordered inventory sections and overall score for one baseline or end
 * inventory period from `get_inventory_section_progress` rows.
 */
export function buildInventoryPeriodView(
  period: ParticipantSprintPeriodOption,
  rows: readonly RawInventorySectionRow[],
  typeScores: readonly RawParticipantTypeScoreRow[],
): {
  sections: ParticipantInventorySectionItem[];
  overall: ParticipantOverallScore;
} {
  const isBaseline = period.source === "baseline_inventory";
  const matched = rows
    .filter((row) =>
      isBaseline
        ? row.baselinePeriodId === period.id
        : row.endPeriodId === period.id,
    )
    .toSorted(
      (a, b) =>
        a.sectionPosition - b.sectionPosition ||
        a.section.localeCompare(b.section, "tr"),
    );

  const sections: ParticipantInventorySectionItem[] = matched.map((row) => ({
    section: row.section,
    score: isBaseline ? row.baselineScore : row.endScore,
  }));

  const stored = typeScores.find(
    (row) =>
      row.evaluationType === period.source &&
      typeof row.score === "number" &&
      Number.isFinite(row.score),
  );
  if (stored && stored.score !== null) {
    return {
      sections,
      overall: { status: "scored", score: Math.round(stored.score * 100) / 100 },
    };
  }

  const sectionAvg = mean(
    sections
      .map((item) => item.score)
      .filter((score): score is number => typeof score === "number" && Number.isFinite(score)),
  );
  return {
    sections,
    overall:
      sectionAvg !== null
        ? { status: "scored", score: sectionAvg }
        : { status: "empty" },
  };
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

/** Loads one participant's sprint or standalone results with strict anonymity. */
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
      deps.fetchPeriodsForParticipant(participantId, auth.role, params.viewTab),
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
          viewTab: params.viewTab,
          isInventory: selectedPeriod ? isInventorySource(selectedPeriod.source) : false,
          periods,
          selectedPeriod,
          isPublished: false,
          overall: { status: "empty" },
          level: null,
          levelBand: [],
          relationCards: [],
          competencies: [],
          competencyDetails: [],
          inventorySections: [],
        },
      };
    }

    const selectedIsInventory = isInventorySource(selectedPeriod.source);

    if (selectedIsInventory) {
      const [typeScores, sectionRows] = await Promise.all([
        deps.fetchParticipantTypeScores(selectedPeriod.id, participantId),
        deps.fetchInventorySections
          ? deps.fetchInventorySections(participantId)
          : Promise.resolve<RawInventorySectionRow[]>([]),
      ]);
      const { sections, overall } = buildInventoryPeriodView(
        selectedPeriod,
        sectionRows,
        typeScores,
      );

      return {
        ok: true,
        data: {
          participant,
          viewTab: params.viewTab,
          isInventory: true,
          periods,
          selectedPeriod,
          isPublished: true,
          overall,
          level: null,
          levelBand: [],
          relationCards: [],
          competencies: [],
          competencyDetails: [],
          inventorySections: sections,
        },
      };
    }

    const [results, typeScores, scoreLevels, weights] = await Promise.all([
      deps.fetchParticipantResults(selectedPeriod.id, participantId),
      deps.fetchParticipantTypeScores(selectedPeriod.id, participantId),
      deps.fetchScoreLevels(selectedPeriod.id),
      deps.fetchTypeWeights(selectedPeriod.id),
    ]);

    const competencyIds = [
      ...new Set(
        results
          .map((row) => row.competencyId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const competenciesRaw =
      competencyIds.length > 0
        ? await deps.fetchCompetencies(competencyIds)
        : [];

    const peerHidden = results.some(
      (row) => row.raterType === "teammate" && row.hiddenByThreshold,
    );

    const overall = buildParticipantOverallScore(
      results,
      typeScores,
      weights,
      peerHidden,
    );
    const { level, levelBand } = buildLevelBandAndInfo(overall, scoreLevels);
    const relationCards = buildRelationCards(results, typeScores, peerHidden);
    const { bars: competencies, details: competencyDetails } =
      buildCompetencyDetailsAndBars(results, competenciesRaw, weights);

    return {
      ok: true,
      data: {
        participant,
        viewTab: params.viewTab,
        isInventory: false,
        periods,
        selectedPeriod,
        isPublished: true,
        overall,
        level,
        levelBand,
        relationCards,
        competencies,
        competencyDetails,
        inventorySections: [],
      },
    };
  } catch (error) {
    console.error("Failed to load participant results", error);
    return {
      ok: false,
      message: "Katılımcı sonuçları yüklenemedi. Lütfen tekrar deneyin.",
    };
  }
}

export type ParticipantResultActionResult = ActionResult<ParticipantSprintResultsData>;
