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

export type AuthorizeProgramLevelResult = { ok: true } | { ok: false; message: string };

export type ProgramLevelOption = {
  id: string;
  label: string;
  rank: number;
};

export type ProgramLevelPeriodRow = {
  periodId: string;
  periodTitle: string | null;
  periodSource: DbPeriodSource;
  sprintName: string;
  teamName: string;
  periodStatus: DbPeriodStatus;
  resultStatus: DbResultStatus;
  displayStatus: PeriodDisplayStatus;
  levels: ProgramLevelOption[];
  selectedLevelId: string | null;
  selectedLevelLabel: string | null;
  locked: boolean;
};

export type ProgramLevelsPageData = {
  periods: ProgramLevelPeriodRow[];
};

export interface LoadProgramLevelsDeps {
  authorize(): Promise<AuthorizeProgramLevelResult>;
  listPeriods(): Promise<unknown>;
  listGeneralScoreLevels(): Promise<unknown>;
  listProgramLevels(): Promise<unknown>;
  listSprints(): Promise<unknown>;
  listTeams(): Promise<unknown>;
  logError?(error: unknown): void;
}

const MISSING_NAME = "—";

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
    const scoreLevels = generalScoreLevelRowsSchema
      .parse(rawScoreLevels)
      .filter((level) => (level.rater_type ?? null) === null);
    const programLevels = programLevelRowsSchema.parse(rawProgramLevels);
    const sprints = sprintRowsSchema.parse(rawSprints);
    const teams = teamRowsSchema.parse(rawTeams);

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
          periodStatus: period.status,
          resultStatus: period.result_status,
          displayStatus: derivePeriodDisplayStatus(period.status, period.result_status),
          levels: options,
          selectedLevelId: selectedOption?.id ?? null,
          selectedLevelLabel: selectedOption?.label ?? null,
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
