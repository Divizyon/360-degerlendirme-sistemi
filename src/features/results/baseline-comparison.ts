// Pure business logic for comparing baseline inventory vs current evaluation
// results for a participant (US 2.3.1, T2.3.1-1).
// No Supabase or Next.js imports so every rule is unit-tested with fakes.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";
import { RATER_TYPE_LABELS } from "@/lib/rater-types";

import {
  computeScoreDelta,
  DEFAULT_SCALE_KEY,
  isHiddenFromViewer,
  PERIOD_SOURCE_LABELS,
  roundTwoDecimals,
  type DbPeriodSource,
  type DbPeriodStatus,
  type DbRaterType,
  type DbResultStatus,
} from "./comparison-shared";

export type ComparisonTrack = "self" | "other";

export type BaselineComparisonPeriodRow = {
  id: string;
  title: string | null;
  source: DbPeriodSource;
  status: DbPeriodStatus;
  resultStatus: DbResultStatus;
  startsAt: string;
  endsAt: string;
  publishedAt: string | null;
  /** Explicit scale identifier when known (e.g. "1-5"); null means incomparable. */
  scaleKey?: string | null;
};

export type BaselineComparisonResultRow = {
  periodId: string;
  participantId: string;
  competencyId: string | null;
  raterType: DbRaterType | null;
  raterId: string | null;
  avgScore: number | null;
  raterCount: number;
  hiddenByThreshold: boolean;
  computedAt: string;
  /** Optional row-level scale key; falls back to period scaleKey. */
  scaleKey?: string | null;
};

export type CompetencyOption = {
  id: string;
  name: string;
};

export type ParticipantOption = {
  id: string;
  name: string;
};

export type TrackPoint = {
  score: number | null;
  sourceLabel: string;
  dateIso: string | null;
  scaleKey: string | null;
  hidden: boolean;
};

export type BaselineComparisonTrackRow = {
  competencyId: string;
  competencyName: string;
  track: ComparisonTrack;
  baseline: TrackPoint | null;
  current: TrackPoint | null;
  comparable: boolean;
  delta: number | null;
  isProgress: boolean;
  incomparableReason: "missing" | "scale_mismatch" | "hidden" | null;
};

export type BaselineComparisonPeriodSummary = {
  id: string;
  title: string;
  source: DbPeriodSource;
  sourceLabel: string;
  dateIso: string;
};

export type BaselineComparisonData = {
  viewerRole: Role;
  canSelectParticipant: boolean;
  participants: ParticipantOption[];
  selectedParticipant: ParticipantOption;
  baselinePeriod: BaselineComparisonPeriodSummary | null;
  availableCurrentPeriods: BaselineComparisonPeriodSummary[];
  selectedCurrentPeriod: BaselineComparisonPeriodSummary | null;
  /** AC4: self-evaluation differences kept separate from other sources. */
  selfRows: BaselineComparisonTrackRow[];
  /** AC4: non-self (teammate / mentor / program_team) differences. */
  otherRows: BaselineComparisonTrackRow[];
};

export interface LoadBaselineComparisonDeps {
  getCurrentUser: () => Promise<
    | { status: "signed-out" }
    | { status: "no-role"; id: string }
    | { status: "ok"; user: { id: string; role: Role } }
  >;
  listParticipants: () => Promise<readonly ParticipantOption[]>;
  getParticipant: (userId: string) => Promise<ParticipantOption | null>;
  listPeriods: () => Promise<readonly BaselineComparisonPeriodRow[]>;
  listParticipantResults: (
    participantId: string,
    periodIds: readonly string[],
  ) => Promise<readonly BaselineComparisonResultRow[]>;
  listCompetencies: (ids: readonly string[]) => Promise<readonly CompetencyOption[]>;
  logError?: (error: unknown) => void;
}

const uuidSchema = z.uuid();

const OTHER_SOURCE_RATER_TYPES: ReadonlySet<DbRaterType> = new Set([
  "teammate",
  "mentor",
  "program_team",
]);

function periodDateIso(period: BaselineComparisonPeriodRow): string {
  return period.publishedAt ?? period.endsAt ?? period.startsAt;
}

function toPeriodSummary(
  period: BaselineComparisonPeriodRow,
): BaselineComparisonPeriodSummary {
  return {
    id: period.id,
    title: period.title?.trim() || PERIOD_SOURCE_LABELS[period.source],
    source: period.source,
    sourceLabel: PERIOD_SOURCE_LABELS[period.source],
    dateIso: periodDateIso(period),
  };
}

/**
 * Aggregates one participant's rows for a single period + competency + track
 * ("self" vs "other"). Uses aggregate rows (`raterId === null`) only so
 * individual mentor/program_team rows are not double-counted.
 */
function buildTrackPoint(input: {
  rows: readonly BaselineComparisonResultRow[];
  period: BaselineComparisonPeriodRow;
  track: ComparisonTrack;
  viewerRole: Role;
}): TrackPoint | null {
  const aggregateRows = input.rows.filter((row) => row.raterId === null);
  const matching = aggregateRows.filter((row) => {
    if (input.track === "self") {
      return row.raterType === "self" || row.raterType === null;
    }
    return row.raterType !== null && OTHER_SOURCE_RATER_TYPES.has(row.raterType);
  });

  if (matching.length === 0) return null;

  let anyHidden = false;
  const visibleScores: number[] = [];
  const sourceNames = new Set<string>();
  const scaleKeys = new Set<string | null>();
  let latestComputedAt: string | null = null;

  for (const row of matching) {
    const hidden = isHiddenFromViewer({
      raterType: row.raterType,
      raterCount: row.raterCount,
      hiddenByThreshold: row.hiddenByThreshold,
      viewerRole: input.viewerRole,
    });
    if (hidden) {
      anyHidden = true;
      continue;
    }
    if (row.avgScore === null) continue;

    visibleScores.push(row.avgScore);
    const relationText = row.raterType ? RATER_TYPE_LABELS[row.raterType] : null;
    sourceNames.add(
      relationText
        ? `${PERIOD_SOURCE_LABELS[input.period.source]} · ${relationText}`
        : PERIOD_SOURCE_LABELS[input.period.source],
    );
    const resolvedScale =
      row.scaleKey !== undefined
        ? row.scaleKey
        : input.period.scaleKey !== undefined
          ? input.period.scaleKey
          : DEFAULT_SCALE_KEY;
    scaleKeys.add(resolvedScale);

    if (
      !latestComputedAt ||
      Date.parse(row.computedAt) > Date.parse(latestComputedAt)
    ) {
      latestComputedAt = row.computedAt;
    }
  }

  if (visibleScores.length === 0) {
    if (anyHidden) {
      return {
        score: null,
        sourceLabel: PERIOD_SOURCE_LABELS[input.period.source],
        dateIso: periodDateIso(input.period),
        scaleKey: null,
        hidden: true,
      };
    }
    return null;
  }

  const average = roundTwoDecimals(
    visibleScores.reduce((sum, score) => sum + score, 0) / visibleScores.length,
  );
  // If multiple visible rows in the same track have conflicting scales, mark scale null (incomparable).
  const singleScale = scaleKeys.size === 1 ? [...scaleKeys][0] : null;

  return {
    score: average,
    sourceLabel: [...sourceNames].join(", "),
    dateIso: latestComputedAt ?? periodDateIso(input.period),
    scaleKey: singleScale,
    hidden: false,
  };
}

/**
 * Pure comparison builder (US 2.3.1 AC1–AC5):
 * - Separates `selfRows` and `otherRows` (AC4)
 * - Computes delta only when both values exist and share the same scale (AC2)
 * - Marks delta >= 0.5 as progress (AC3)
 * - Leaves missing / incomparable / hidden rows with `comparable: false` (AC5)
 */
export function buildBaselineComparison(input: {
  baselinePeriod: BaselineComparisonPeriodRow | null;
  currentPeriod: BaselineComparisonPeriodRow | null;
  results: readonly BaselineComparisonResultRow[];
  competencies: readonly CompetencyOption[];
  viewerRole: Role;
}): {
  selfRows: BaselineComparisonTrackRow[];
  otherRows: BaselineComparisonTrackRow[];
} {
  const { baselinePeriod, currentPeriod, results, competencies, viewerRole } =
    input;
  if (!baselinePeriod && !currentPeriod) {
    return { selfRows: [], otherRows: [] };
  }

  const competencyNameById = new Map<string, string>(
    competencies.map((c) => [c.id, c.name]),
  );

  const competencyIds = new Set<string>();
  for (const row of results) {
    if (row.competencyId) competencyIds.add(row.competencyId);
  }

  const sortedCompetencyIds = [...competencyIds].sort((a, b) =>
    (competencyNameById.get(a) ?? a).localeCompare(
      competencyNameById.get(b) ?? b,
      "tr",
    ),
  );

  const selfRows: BaselineComparisonTrackRow[] = [];
  const otherRows: BaselineComparisonTrackRow[] = [];

  for (const competencyId of sortedCompetencyIds) {
    const competencyName =
      competencyNameById.get(competencyId) ?? "Bilinmeyen yetkinlik";
    const baselineCompRows = baselinePeriod
      ? results.filter(
          (row) =>
            row.periodId === baselinePeriod.id &&
            row.competencyId === competencyId,
        )
      : [];
    const currentCompRows = currentPeriod
      ? results.filter(
          (row) =>
            row.periodId === currentPeriod.id &&
            row.competencyId === competencyId,
        )
      : [];

    for (const track of ["self", "other"] as const) {
      const baseline = baselinePeriod
        ? buildTrackPoint({
            rows: baselineCompRows,
            period: baselinePeriod,
            track,
            viewerRole,
          })
        : null;
      const current = currentPeriod
        ? buildTrackPoint({
            rows: currentCompRows,
            period: currentPeriod,
            track,
            viewerRole,
          })
        : null;

      if (!baseline && !current) continue;

      const hidden = Boolean(baseline?.hidden || current?.hidden);
      const calc = computeScoreDelta({
        baselineScore: baseline?.score ?? null,
        currentScore: current?.score ?? null,
        baselineScaleKey: baseline?.scaleKey ?? null,
        currentScaleKey: current?.scaleKey ?? null,
        hidden,
      });

      const trackRow: BaselineComparisonTrackRow = {
        competencyId,
        competencyName,
        track,
        baseline,
        current,
        comparable: calc.comparable,
        delta: calc.delta,
        isProgress: calc.isProgress,
        incomparableReason: calc.comparable ? null : calc.reason,
      };

      if (track === "self") selfRows.push(trackRow);
      else otherRows.push(trackRow);
    }
  }

  return { selfRows, otherRows };
}

/** Loads authorized baseline vs current comparison data for a participant. */
export async function loadBaselineComparison(
  request: { participantId?: string; currentPeriodId?: string },
  deps: LoadBaselineComparisonDeps,
): Promise<ActionResult<BaselineComparisonData>> {
  try {
    const current = await deps.getCurrentUser();
    if (current.status === "signed-out") {
      return { ok: false, message: AUTH_MESSAGES.notSignedIn };
    }
    if (current.status === "no-role") {
      return { ok: false, message: AUTH_MESSAGES.noRole };
    }

    const viewerRole = current.user.role;
    const isProgramTeam = viewerRole === "program_ekibi";

    let targetParticipantId = current.user.id;
    if (request.participantId) {
      const parsedParticipant = uuidSchema.safeParse(request.participantId);
      if (!parsedParticipant.success) {
        return { ok: false, message: "Geçersiz katılımcı kimliği." };
      }
      if (!isProgramTeam && parsedParticipant.data !== current.user.id) {
        return { ok: false, message: AUTH_MESSAGES.forbidden };
      }
      targetParticipantId = parsedParticipant.data;
    }

    const [participants, targetParticipant, allPeriods] = await Promise.all([
      isProgramTeam ? deps.listParticipants() : Promise.resolve([]),
      deps.getParticipant(targetParticipantId),
      deps.listPeriods(),
    ]);

    const resolvedParticipant =
      targetParticipant ?? { id: targetParticipantId, name: "Katılımcı" };

    // Non-program-team viewers only see published system/imported periods (and baseline inventory).
    const visiblePeriods = allPeriods.filter((period) => {
      if (isProgramTeam) return period.status !== "draft";
      if (period.source === "baseline_inventory") return period.status !== "draft";
      return period.resultStatus === "published";
    });

    const baselinePeriods = visiblePeriods
      .filter((period) => period.source === "baseline_inventory")
      .sort(
        (a, b) =>
          Date.parse(periodDateIso(b)) - Date.parse(periodDateIso(a)),
      );
    const baselinePeriod = baselinePeriods[0] ?? null;

    const currentCandidates = visiblePeriods
      .filter((period) => period.source !== "baseline_inventory")
      .sort(
        (a, b) =>
          Date.parse(periodDateIso(b)) - Date.parse(periodDateIso(a)),
      );

    const requestedCurrentId = request.currentPeriodId?.trim();
    const selectedCurrentPeriodRow =
      (requestedCurrentId
        ? currentCandidates.find((p) => p.id === requestedCurrentId)
        : undefined) ??
      currentCandidates[0] ??
      null;

    const periodIdsToLoad = [
      baselinePeriod?.id,
      selectedCurrentPeriodRow?.id,
    ].filter((id): id is string => Boolean(id));

    const results =
      periodIdsToLoad.length > 0
        ? await deps.listParticipantResults(
            resolvedParticipant.id,
            periodIdsToLoad,
          )
        : [];

    const competencyIds = [
      ...new Set(
        results
          .map((row) => row.competencyId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const competencies =
      competencyIds.length > 0
        ? await deps.listCompetencies(competencyIds)
        : [];

    const { selfRows, otherRows } = buildBaselineComparison({
      baselinePeriod,
      currentPeriod: selectedCurrentPeriodRow,
      results,
      competencies,
      viewerRole,
    });

    return {
      ok: true,
      data: {
        viewerRole,
        canSelectParticipant: isProgramTeam,
        participants: [...participants].sort((a, b) =>
          a.name.localeCompare(b.name, "tr"),
        ),
        selectedParticipant: resolvedParticipant,
        baselinePeriod: baselinePeriod ? toPeriodSummary(baselinePeriod) : null,
        availableCurrentPeriods: currentCandidates.map(toPeriodSummary),
        selectedCurrentPeriod: selectedCurrentPeriodRow
          ? toPeriodSummary(selectedCurrentPeriodRow)
          : null,
        selfRows,
        otherRows,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return {
      ok: false,
      message: "Karşılaştırma verileri yüklenemedi. Lütfen tekrar deneyin.",
    };
  }
}
