// Program düzeyi seviye sayfası verisini yükler (US 5.1.1, CU-z8r3feb5ym).
// Saf kurallar: Supabase bağlantısı data.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import {
  type DbPeriodStatus,
  type DbResultStatus,
  derivePeriodDisplayStatus,
  type PeriodDisplayStatus,
} from "@/lib/status-labels";

import { type DbPeriodSource, isProgramLevelLocked, PROGRAM_LEVEL_MESSAGES } from "./rules";
import { countRounds, readRound, roundGroupKey, roundText } from "@/features/period/period-round-label";

export type AuthorizeProgramLevelResult = { ok: true } | { ok: false; message: string };

export type ProgramLevelOption = {
  id: string;
  label: string;
  rank: number;
  /** Score range of the level (score_levels.min_score / max_score). */
  minScore: number;
  maxScore: number;
};

/** Who entered the program level and when (program_levels.entered_by, updated_at); null when unknown. */
export type ProgramLevelEntry = { byName: string | null; at: string };

export type ProgramLevelPeriodRow = {
  periodId: string;
  periodTitle: string | null;
  periodSource: DbPeriodSource;
  sprintName: string;
  teamName: string;
  /** "2. değerlendirme" when the sprint and squad has more than one evaluation; null otherwise. */
  roundLabel?: string | null;
  periodStatus: DbPeriodStatus;
  resultStatus: DbResultStatus;
  displayStatus: PeriodDisplayStatus;
  levels: ProgramLevelOption[];
  selectedLevelId: string | null;
  selectedLevelLabel: string | null;
  entry: ProgramLevelEntry | null;
  locked: boolean;
};

export type ProgramLevelsPageData = {
  periods: ProgramLevelPeriodRow[];
};

/**
 * Seçili sprint/ekip dönemlerine karşılık gelen tek ProgramLevelPeriodRow satırını seçer.
 * Önce preferredPeriodId aranır; yoksa periodIds içinden seviyesi seçilmiş, sonra seviye listesi olan,
 * en son ilk eşleşen satır döner.
 */
export function selectProgramLevelRow(
  rows: readonly ProgramLevelPeriodRow[],
  periodIds: readonly string[],
  preferredPeriodId?: string | null,
): ProgramLevelPeriodRow | null {
  if (preferredPeriodId) {
    const preferred = rows.find((row) => row.periodId === preferredPeriodId);
    if (preferred) return preferred;
  }
  if (periodIds.length === 0) return null;
  const idSet = new Set(periodIds);
  const matching = rows.filter((row) => idSet.has(row.periodId));
  if (matching.length === 0) return null;
  return (
    matching.find((row) => row.selectedLevelId !== null) ??
    matching.find((row) => row.levels.length > 0) ??
    matching[0]
  );
}

export interface LoadProgramLevelsDeps {
  authorize(): Promise<AuthorizeProgramLevelResult>;
  listPeriods(): Promise<unknown>;
  listGeneralScoreLevels(): Promise<unknown>;
  listProgramLevels(): Promise<unknown>;
  listSprints(): Promise<unknown>;
  listTeams(): Promise<unknown>;
  /** Names for "kim girdi"; optional, without it the name is not shown. */
  listUsersByIds?(ids: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

const MISSING_NAME = "—";

function roundLabelOf(
  period: { id: string; sprint_id: number | null; team_id: number | null; source: string },
  roundById: ReadonlyMap<string, number>,
  counts: ReadonlyMap<string, number>,
): string | null {
  if (period.sprint_id === null || period.team_id === null) return null;
  const count = counts.get(roundGroupKey({ sprintId: period.sprint_id, teamId: period.team_id, source: period.source })) ?? 1;
  return count > 1 ? roundText(roundById.get(period.id) ?? 1) : null;
}

const periodRowsSchema = z.array(
  z.object({
    id: z.string(),
    title: z.string().nullable(),
    source: z.enum(["system", "baseline_inventory", "peer_import", "end_inventory"]),
    sprint_id: z.number().nullable(),
    team_id: z.number().nullable(),
    status: z.enum(["draft", "active", "closed"]),
    result_status: z.enum(["pending", "approved", "published"]),
    starts_at: z.string(),
  }),
);

const generalScoreLevelRowsSchema = z.array(
  z.object({
    id: z.string(),
    period_id: z.string(),
    label: z.string(),
    min_score: z.coerce.number(),
    max_score: z.coerce.number(),
    rater_type: z.string().nullable().optional(),
  }),
);

const programLevelRowsSchema = z.array(
  z.object({
    period_id: z.string(),
    level_id: z.string(),
    entered_by: z.string().nullable().optional(),
    updated_at: z.string().optional(),
  }),
);

const sprintRowsSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
    starts_on: z.string().nullable().optional(),
  }),
);

const teamRowsSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
  }),
);

export async function loadProgramLevels(
  deps: LoadProgramLevelsDeps,
): Promise<ActionResult<ProgramLevelsPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const [rawPeriods, rawScoreLevels, rawProgramLevels, rawSprints, rawTeams] = await Promise.all([
      deps.listPeriods(),
      deps.listGeneralScoreLevels(),
      deps.listProgramLevels(),
      deps.listSprints(),
      deps.listTeams(),
    ]);

    const periods = periodRowsSchema.parse(rawPeriods);
    // Several evaluations per sprint and squad (Efe, 21 Ara): round is read from the raw
    // rows (not in the generated types yet) and shown only when a group has more than one.
    const roundById = new Map(
      (Array.isArray(rawPeriods) ? (rawPeriods as unknown[]) : []).flatMap((row) =>
        typeof row === "object" && row !== null && "id" in row && typeof row.id === "string" ? [[row.id, readRound(row)] as const] : [],
      ),
    );
    const roundCounts = countRounds(
      periods.map((period) => ({ sprintId: period.sprint_id, teamId: period.team_id, source: period.source })),
    );
    const scoreLevels = generalScoreLevelRowsSchema
      .parse(rawScoreLevels)
      .filter((level) => (level.rater_type ?? null) === null);
    const programLevels = programLevelRowsSchema.parse(rawProgramLevels);
    const sprints = sprintRowsSchema.parse(rawSprints);
    const teams = teamRowsSchema.parse(rawTeams);
    const userNames = await loadUserNames(
      deps,
      [...new Set(programLevels.flatMap((row) => (row.entered_by ? [row.entered_by] : [])))],
    );
    const entryByPeriod = new Map(
      programLevels.flatMap((row) =>
        row.updated_at
          ? [[row.period_id, { byName: row.entered_by ? (userNames.get(row.entered_by) ?? null) : null, at: row.updated_at }] as const]
          : [],
      ),
    );

    const sprintById = new Map(sprints.map((sprint) => [sprint.id, sprint]));
    const teamById = new Map(teams.map((team) => [team.id, team.name]));
    const selectedByPeriod = new Map(programLevels.map((row) => [row.period_id, row.level_id]));

    const levelsByPeriod = new Map<string, (typeof scoreLevels)[number][]>();
    for (const level of scoreLevels) {
      const list = levelsByPeriod.get(level.period_id) ?? [];
      list.push(level);
      levelsByPeriod.set(level.period_id, list);
    }

    const mapped = periods.map((period) => {
      const sprint = period.sprint_id !== null ? sprintById.get(period.sprint_id) : undefined;
      const teamName = (period.team_id !== null ? teamById.get(period.team_id) : undefined) ?? MISSING_NAME;

      const sortedLevels = (levelsByPeriod.get(period.id) ?? []).toSorted(
        (a, b) => a.min_score - b.min_score || a.max_score - b.max_score || a.label.localeCompare(b.label, "tr"),
      );
      const options: ProgramLevelOption[] = sortedLevels.map((level, index) => ({
        id: level.id,
        label: level.label,
        rank: index + 1,
        minScore: level.min_score,
        maxScore: level.max_score,
      }));

      const rawSelectedId = selectedByPeriod.get(period.id) ?? null;
      const selectedOption = rawSelectedId ? options.find((option) => option.id === rawSelectedId) : undefined;

      return {
        row: {
          periodId: period.id,
          periodTitle: period.title,
          periodSource: period.source,
          sprintName: sprint?.name ?? MISSING_NAME,
          teamName,
          roundLabel: roundLabelOf(period, roundById, roundCounts),
          periodStatus: period.status,
          resultStatus: period.result_status,
          displayStatus: derivePeriodDisplayStatus(period.status, period.result_status),
          levels: options,
          selectedLevelId: selectedOption?.id ?? null,
          selectedLevelLabel: selectedOption?.label ?? null,
          entry: selectedOption ? (entryByPeriod.get(period.id) ?? null) : null,
          locked: isProgramLevelLocked(period.result_status),
        } satisfies ProgramLevelPeriodRow,
        sprintStartsOn: sprint?.starts_on ?? null,
        sprintId: period.sprint_id,
        periodStartsAt: period.starts_at,
      };
    });

    // Sıra: sprint yeniden eskiye, sonra ekip adı (A-Z).
    mapped.sort((a, b) => {
      const dateA = a.sprintStartsOn ?? "";
      const dateB = b.sprintStartsOn ?? "";
      if (dateA !== dateB) return dateB.localeCompare(dateA);

      const sprintIdDiff = (b.sprintId ?? Number.NEGATIVE_INFINITY) - (a.sprintId ?? Number.NEGATIVE_INFINITY);
      if (sprintIdDiff !== 0) return sprintIdDiff;

      const teamDiff = a.row.teamName.localeCompare(b.row.teamName, "tr");
      if (teamDiff !== 0) return teamDiff;

      return b.periodStartsAt.localeCompare(a.periodStartsAt) || a.row.periodId.localeCompare(b.row.periodId);
    });

    return {
      ok: true,
      data: {
        periods: mapped.map((item) => item.row),
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: PROGRAM_LEVEL_MESSAGES.loadFailed };
  }
}

const userRowsSchema = z.array(z.object({ id: z.string(), name: z.string().nullable(), surname: z.string().nullable() }));

/** "Ad Soyad" by user id. A failed read only hides the names; the page still loads. */
async function loadUserNames(deps: LoadProgramLevelsDeps, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0 || !deps.listUsersByIds) return new Map();
  try {
    const rows = userRowsSchema.parse(await deps.listUsersByIds(ids));
    return new Map(
      rows.flatMap((row) => {
        const name = [row.name, row.surname].map((part) => part?.trim()).filter(Boolean).join(" ");
        return name ? [[row.id, name] as const] : [];
      }),
    );
  } catch (error) {
    deps.logError?.(error);
    return new Map();
  }
}
