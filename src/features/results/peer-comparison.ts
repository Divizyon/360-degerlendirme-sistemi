// Pure business logic for comparing two peer (teammate) evaluation periods for
// a participant, including imported Google Forms periods (US 2.3.2, T2.3.2-1).
// Reuses threshold and delta rules from `comparison-shared.ts` / `result-rows.ts`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

import {
  computeResultsFromPeriodScores,
  type CompetencyOption,
  type ParticipantOption,
} from "./baseline-comparison";
import {
  canRevealThresholdHidden,
  computeScoreDelta,
  DEFAULT_SCALE_KEY,
  isHiddenFromViewer,
  PERIOD_SOURCE_LABELS,
  type DbPeriodSource,
  type DbPeriodStatus,
  type DbResultStatus,
} from "./comparison-shared";
import type { PeriodScoreRow, QuestionWeights } from "./period-scores";
import { MIN_ANONYMOUS_RATER_COUNT } from "./result-rows";

export const INCOMPARABLE_BELOW_THRESHOLD_LABEL =
  "Karşılaştırılamaz (eşik altı)";

export type PeerComparisonPeriodRow = {
  id: string;
  title: string | null;
  source: DbPeriodSource;
  status: DbPeriodStatus;
  resultStatus: DbResultStatus;
  startsAt: string;
  endsAt: string;
  publishedAt: string | null;
  scaleKey?: string | null;
};

export type PeerResultRow = {
  periodId: string;
  participantId: string;
  competencyId: string | null;
  raterId: string | null;
  avgScore: number | null;
  raterCount: number;
  hiddenByThreshold: boolean;
  computedAt: string;
  scaleKey?: string | null;
};

export type PeerQuestionRow = {
  periodId: string;
  competencyId: string;
  bankQuestionId: string | null;
  body: string;
  raterTypes: readonly string[];
};

export type PeerComparisonPeriodSummary = {
  id: string;
  title: string;
  source: DbPeriodSource;
  sourceLabel: string;
  dateIso: string;
};

export type PeerPointView = {
  score: number | null;
  raterCount: number;
  hidden: boolean;
  /** True for program_ekibi when viewing a score that is below the anonymity threshold. */
  belowThresholdForParticipant: boolean;
  dateIso: string | null;
};

export type PeerComparisonRow = {
  competencyId: string;
  competencyName: string;
  first: PeerPointView | null;
  second: PeerPointView | null;
  comparable: boolean;
  delta: number | null;
  isProgress: boolean;
  incomparableReason:
    | "missing"
    | "scale_mismatch"
    | "hidden"
    | "below_threshold"
    | null;
  /** AC4: true for program_ekibi when either period is below the anonymity threshold (< 3 raters). */
  belowThreshold: boolean;
  /** AC3: true when rater counts differ between the two periods (only revealed if viewer can see counts). */
  raterCountDiffers: boolean;
  /** AC3: true when the teammate question set differs between the two periods. */
  questionSetDiffers: boolean;
};

export type PeerComparisonData = {
  viewerRole: Role;
  canSelectParticipant: boolean;
  participants: ParticipantOption[];
  selectedParticipant: ParticipantOption;
  availablePeriods: PeerComparisonPeriodSummary[];
  firstPeriod: PeerComparisonPeriodSummary | null;
  secondPeriod: PeerComparisonPeriodSummary | null;
  /** AC3: global warnings summarizing rater count or question set differences across compared periods. */
  warnings: string[];
  rows: PeerComparisonRow[];
};

export interface LoadPeerComparisonDeps {
  getCurrentUser: () => Promise<
    | { status: "signed-out" }
    | { status: "no-role"; id: string }
    | { status: "ok"; user: { id: string; role: Role } }
  >;
  listParticipants: () => Promise<readonly ParticipantOption[]>;
  getParticipant: (userId: string) => Promise<ParticipantOption | null>;
  listPeriods: () => Promise<readonly PeerComparisonPeriodRow[]>;
  listPeerResults: (
    participantId: string,
    periodIds: readonly string[],
  ) => Promise<readonly PeerResultRow[]>;
  listPeriodScores: (periodId: string) => Promise<readonly PeriodScoreRow[]>;
  listQuestionWeights: (periodId: string) => Promise<QuestionWeights>;
  listPeriodQuestions: (
    periodIds: readonly string[],
  ) => Promise<readonly PeerQuestionRow[]>;
  listCompetencies: (ids: readonly string[]) => Promise<readonly CompetencyOption[]>;
  logError?: (error: unknown) => void;
}

const uuidSchema = z.uuid();

const PEER_COMPARABLE_SOURCES: ReadonlySet<DbPeriodSource> = new Set([
  "system",
  "peer_import",
]);

function periodDateIso(period: PeerComparisonPeriodRow): string {
  return period.publishedAt ?? period.endsAt ?? period.startsAt;
}

function toSummary(period: PeerComparisonPeriodRow): PeerComparisonPeriodSummary {
  return {
    id: period.id,
    title: period.title?.trim() || PERIOD_SOURCE_LABELS[period.source],
    source: period.source,
    sourceLabel: PERIOD_SOURCE_LABELS[period.source],
    dateIso: periodDateIso(period),
  };
}

/**
 * Produces a deterministic signature of teammate questions for `(periodId, competencyId)`
 * so AC3 can detect when two periods used different question sets.
 */
export function buildQuestionSetSignature(
  questions: readonly PeerQuestionRow[],
  periodId: string,
  competencyId: string,
): string | null {
  const keys = questions
    .filter(
      (q) =>
        q.periodId === periodId &&
        q.competencyId === competencyId &&
        q.raterTypes.includes("teammate"),
    )
    .map((q) => q.bankQuestionId ?? q.body.trim().toLocaleLowerCase("tr-TR"))
    .sort();

  if (keys.length === 0) return null;
  return keys.join("|");
}

/**
 * Pure peer-to-peer period comparison builder (US 2.3.2 AC1–AC5).
 * - AC2: computes `second - first` for comparable competencies
 * - AC3: flags rater count and question set differences
 * - AC4: withholds `< 3` / `hidden_by_threshold` peer scores & deltas from participants;
 *        reveals them to `program_ekibi`
 * - AC5: missing values stay `null` (never treated as 0)
 */
export function buildPeerComparison(input: {
  firstPeriod: PeerComparisonPeriodRow | null;
  secondPeriod: PeerComparisonPeriodRow | null;
  results: readonly PeerResultRow[];
  questions: readonly PeerQuestionRow[];
  competencies: readonly CompetencyOption[];
  viewerRole: Role;
}): { rows: PeerComparisonRow[]; warnings: string[] } {
  const {
    firstPeriod,
    secondPeriod,
    results,
    questions,
    competencies,
    viewerRole,
  } = input;

  if (!firstPeriod || !secondPeriod) {
    return { rows: [], warnings: [] };
  }

  const competencyNameById = new Map<string, string>(
    competencies.map((c) => [c.id, c.name]),
  );

  // Use aggregate teammate rows (`raterId === null`) only.
  const aggregateRows = results.filter((row) => row.raterId === null);

  const competencyIds = new Set<string>();
  for (const row of aggregateRows) {
    if (row.competencyId) competencyIds.add(row.competencyId);
  }

  const sortedIds = [...competencyIds].sort((a, b) =>
    (competencyNameById.get(a) ?? a).localeCompare(
      competencyNameById.get(b) ?? b,
      "tr",
    ),
  );

  const revealHidden = canRevealThresholdHidden(viewerRole);
  let anyRaterCountDiffers = false;
  let anyQuestionSetDiffers = false;

  const rows: PeerComparisonRow[] = [];

  for (const competencyId of sortedIds) {
    const firstRow =
      aggregateRows.find(
        (r) => r.periodId === firstPeriod.id && r.competencyId === competencyId,
      ) ?? null;
    const secondRow =
      aggregateRows.find(
        (r) => r.periodId === secondPeriod.id && r.competencyId === competencyId,
      ) ?? null;

    const firstPoint = toPoint(firstRow, viewerRole);
    const secondPoint = toPoint(secondRow, viewerRole);

    const hidden = Boolean(firstPoint?.hidden || secondPoint?.hidden);
    const belowThreshold = Boolean(
      firstPoint?.belowThresholdForParticipant ||
        secondPoint?.belowThresholdForParticipant,
    );

    const firstScale =
      firstRow?.scaleKey !== undefined
        ? firstRow.scaleKey
        : firstPeriod.scaleKey !== undefined
          ? firstPeriod.scaleKey
          : DEFAULT_SCALE_KEY;
    const secondScale =
      secondRow?.scaleKey !== undefined
        ? secondRow.scaleKey
        : secondPeriod.scaleKey !== undefined
          ? secondPeriod.scaleKey
          : DEFAULT_SCALE_KEY;

    // AC4 + AGENTS.md §6: threshold restricts what participants see; program_ekibi
    // sees below-threshold scores and their delta alongside the below-threshold note.
    const calc = hidden
      ? ({
          comparable: false,
          delta: null,
          isProgress: false,
          reason: "hidden",
        } as const)
      : belowThreshold && !revealHidden
        ? ({
            comparable: false,
            delta: null,
            isProgress: false,
            reason: "below_threshold",
          } as const)
        : computeScoreDelta({
            baselineScore: firstPoint?.score ?? null,
            currentScore: secondPoint?.score ?? null,
            baselineScaleKey: firstRow ? firstScale : null,
            currentScaleKey: secondRow ? secondScale : null,
            hidden: false,
          });

    // AC3: check rater count difference when both periods have non-hidden results
    // (or program_ekibi is viewing). Never leak exact rater counts of hidden rows to participants.
    const canCompareRaterCounts =
      firstRow !== null &&
      secondRow !== null &&
      firstRow.avgScore !== null &&
      secondRow.avgScore !== null &&
      (!hidden || revealHidden);
    const raterCountDiffers =
      canCompareRaterCounts && firstRow.raterCount !== secondRow.raterCount;

    // AC3: check question set difference. Imported Google Forms periods (`peer_import`)
    // may have no `period_questions` rows; comparing a system period with an imported
    // period without matching signatures also triggers the question-set warning.
    const firstSig = buildQuestionSetSignature(
      questions,
      firstPeriod.id,
      competencyId,
    );
    const secondSig = buildQuestionSetSignature(
      questions,
      secondPeriod.id,
      competencyId,
    );
    const questionSetDiffers =
      firstSig !== secondSig ||
      (firstSig === null &&
        secondSig === null &&
        firstPeriod.source !== secondPeriod.source);

    if (raterCountDiffers) anyRaterCountDiffers = true;
    if (questionSetDiffers) anyQuestionSetDiffers = true;

    rows.push({
      competencyId,
      competencyName:
        competencyNameById.get(competencyId) ?? "Bilinmeyen yetkinlik",
      first: firstPoint,
      second: secondPoint,
      comparable: calc.comparable,
      delta: calc.delta,
      isProgress: calc.isProgress,
      incomparableReason: calc.comparable ? null : calc.reason,
      belowThreshold: !hidden && belowThreshold,
      raterCountDiffers,
      questionSetDiffers,
    });
  }

  const warnings: string[] = [];
  if (anyRaterCountDiffers) {
    warnings.push(
      "Seçilen iki dönem arasında bazı yetkinliklerde değerlendirici sayısı farklıdır; farkları bu bilgiyle yorumlayın.",
    );
  }
  if (anyQuestionSetDiffers) {
    warnings.push(
      "Seçilen iki dönemin akran soru setleri farklıdır (veya aktarılan dönemle soru eşleşmesi doğrulanamamıştır).",
    );
  }

  return { rows, warnings };
}

function toPoint(
  row: PeerResultRow | null,
  viewerRole: Role,
): PeerPointView | null {
  if (!row) return null;

  const belowThreshold =
    row.hiddenByThreshold ||
    (row.avgScore !== null && row.raterCount < MIN_ANONYMOUS_RATER_COUNT);

  const hidden = isHiddenFromViewer({
    raterType: "teammate",
    raterCount: row.raterCount,
    hiddenByThreshold: row.hiddenByThreshold,
    viewerRole,
  });

  if (hidden) {
    return {
      score: null,
      raterCount: 0,
      hidden: true,
      belowThresholdForParticipant: true,
      dateIso: row.computedAt,
    };
  }

  return {
    score: row.avgScore,
    raterCount: row.raterCount,
    hidden: false,
    belowThresholdForParticipant: belowThreshold,
    dateIso: row.computedAt,
  };
}

/** Loads authorized peer comparison data for two selected periods (US 2.3.2). */
export async function loadPeerComparison(
  request: {
    participantId?: string;
    firstPeriodId?: string;
    secondPeriodId?: string;
  },
  deps: LoadPeerComparisonDeps,
): Promise<ActionResult<PeerComparisonData>> {
  try {
    const current = await deps.getCurrentUser();
    if (current.status === "signed-out") {
      return { ok: false, message: AUTH_MESSAGES.notSignedIn };
    }
    if (current.status === "no-role") {
      return { ok: false, message: AUTH_MESSAGES.noRole };
    }

    const viewerRole = current.user.role;
    if (viewerRole !== "program_ekibi") {
      return { ok: false, message: AUTH_MESSAGES.forbidden };
    }

    let requestedParticipantId: string | null = null;
    if (request.participantId) {
      const parsed = uuidSchema.safeParse(request.participantId);
      if (!parsed.success) {
        return { ok: false, message: "Geçersiz katılımcı kimliği." };
      }
      requestedParticipantId = parsed.data;
    }

    const [participants, allPeriods] = await Promise.all([
      deps.listParticipants(),
      deps.listPeriods(),
    ]);

    const sortedParticipants = [...participants].sort((a, b) =>
      a.name.localeCompare(b.name, "tr"),
    );
    const targetParticipantId =
      requestedParticipantId ?? sortedParticipants[0]?.id ?? null;

    let resolvedParticipant: ParticipantOption;
    if (targetParticipantId === null) {
      resolvedParticipant = { id: current.user.id, name: "Katılımcı" };
    } else {
      const matched = sortedParticipants.find((p) => p.id === targetParticipantId);
      resolvedParticipant =
        matched ??
        (await deps.getParticipant(targetParticipantId)) ?? {
          id: targetParticipantId,
          name: "Katılımcı",
        };
    }

    // AC1: include both system periods (non-draft) and imported Google Forms
    // (`peer_import`) periods (no draft filter, matching US 2.2.1 / US 2.3.1).
    const peerPeriods = allPeriods
      .filter((period) => {
        if (!PEER_COMPARABLE_SOURCES.has(period.source)) return false;
        if (period.source === "peer_import") return true;
        return period.status !== "draft";
      })
      .sort((a, b) => Date.parse(periodDateIso(a)) - Date.parse(periodDateIso(b)));

    const secondPeriodRow =
      (request.secondPeriodId
        ? peerPeriods.find((p) => p.id === request.secondPeriodId)
        : undefined) ??
      peerPeriods[peerPeriods.length - 1] ??
      null;

    const firstPeriodRow =
      (request.firstPeriodId
        ? peerPeriods.find((p) => p.id === request.firstPeriodId)
        : undefined) ??
      peerPeriods.find((p) => p.id !== secondPeriodRow?.id) ??
      null;

    const selectedPeriods = [firstPeriodRow, secondPeriodRow].filter(
      (period, index, arr): period is PeerComparisonPeriodRow =>
        period !== null && arr.findIndex((item) => item?.id === period.id) === index,
    );
    const selectedPeriodIds = selectedPeriods.map((period) => period.id);

    let results: PeerResultRow[] = [];
    let questions: readonly PeerQuestionRow[] = [];
    if (selectedPeriods.length > 0) {
      const peerImportPeriods =
        targetParticipantId !== null
          ? selectedPeriods.filter((period) => period.source === "peer_import")
          : [];
      const systemPeriodIds =
        targetParticipantId !== null
          ? selectedPeriods
              .filter((period) => period.source === "system")
              .map((period) => period.id)
          : [];

      const [importResultArrays, systemResults, loadedQuestions] =
        await Promise.all([
          Promise.all(
            peerImportPeriods.map(async (period) => {
              const [scoreRows, questionWeights] = await Promise.all([
                deps.listPeriodScores(period.id),
                deps.listQuestionWeights(period.id),
              ]);
              return computeResultsFromPeriodScores({
                period,
                participantId: targetParticipantId!,
                scoreRows,
                questionWeights,
              })
                .filter((row) => row.raterType === "teammate")
                .map(
                  (row): PeerResultRow => ({
                    periodId: row.periodId,
                    participantId: row.participantId,
                    competencyId: row.competencyId,
                    raterId: row.raterId,
                    avgScore: row.avgScore,
                    raterCount: row.raterCount,
                    hiddenByThreshold: row.hiddenByThreshold,
                    computedAt: row.computedAt,
                    scaleKey: row.scaleKey,
                  }),
                );
            }),
          ),
          systemPeriodIds.length > 0
            ? deps.listPeerResults(targetParticipantId!, systemPeriodIds)
            : Promise.resolve([]),
          deps.listPeriodQuestions(selectedPeriodIds),
        ]);

      results = [...importResultArrays.flat(), ...systemResults];
      questions = loadedQuestions;
    }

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

    const { rows, warnings } = buildPeerComparison({
      firstPeriod: firstPeriodRow,
      secondPeriod: secondPeriodRow,
      results,
      questions,
      competencies,
      viewerRole,
    });

    return {
      ok: true,
      data: {
        viewerRole,
        canSelectParticipant: true,
        participants: sortedParticipants,
        selectedParticipant: resolvedParticipant,
        availablePeriods: peerPeriods.map(toSummary),
        firstPeriod: firstPeriodRow ? toSummary(firstPeriodRow) : null,
        secondPeriod: secondPeriodRow ? toSummary(secondPeriodRow) : null,
        warnings,
        rows,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return {
      ok: false,
      message: "Akran karşılaştırması yüklenemedi. Lütfen tekrar deneyin.",
    };
  }
}
