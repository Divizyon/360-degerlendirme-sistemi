// Mentorun sorumlu olduğu ekibin toplu sonuçlarını yükler (US 6.1.1).
// Yalnızca saf kurallar; Supabase bağlantısı data.ts ve rpc.ts'dedir.
import type { ActionResult } from "@/lib/action-result";

import {
  buildMentorTeamView,
  type MentorTeamRaterType,
  type MentorTeamScoreRow,
  type MentorTeamView,
} from "./mentor-team-scores";
import {
  competencyRowsSchema,
  mentorTeamPeriodRowsSchema,
  mentorTeamScoreRowsSchema,
  periodUuidSchema,
  sprintRowsSchema,
  teamRowsSchema,
} from "./schemas";

export const MENTOR_TEAM_RESULTS_MESSAGES = {
  forbidden: "Erişim yetkiniz yok",
  noPublishedPeriods: "Henüz sonucu yayımlanmış bir ekip döneminiz yok.",
  peerThresholdNote: "Akran puanları yalnız 3 ve üzeri değerlendiricisi olan katılımcılar için hesaba katılır.",
  loadFailed: "Ekip sonuçları yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export type MentorTeamPeriodOption = {
  id: string;
  label: string;
};

export type MentorTeamResultsPageData = {
  /** Mentorun dönem açılışında kayıtlı olduğu yayımlanmış ekip dönemleri, yeniden eskiye. */
  periods: MentorTeamPeriodOption[];
  /** Seçili dönem; yayımlanmış dönem yoksa null. */
  selectedPeriod: MentorTeamPeriodOption | null;
  /** Seçili dönemin toplu ekip sonuçları; dönem yoksa null. */
  view: MentorTeamView | null;
};

export type AuthorizeResult = { ok: true } | { ok: false; message: string };

export interface LoadMentorTeamResultsDeps {
  /** Oturum ve rol kontrolü (requireRole(["mentor"])); reddi kendisi kaydeder. */
  authorize(): Promise<AuthorizeResult>;
  /** Yetkisiz/yayımsız/başka ekibin dönemi istendiğinde merkezi ret kaydı yazar. */
  recordScopeDenied(periodId: string): Promise<void>;
  listMentorTeamPeriods(): Promise<unknown>;
  listSprints(ids: number[]): Promise<unknown>;
  listTeams(ids: number[]): Promise<unknown>;
  getMentorTeamScores(periodId: string): Promise<unknown>;
  listCompetencies(ids: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

/** URL'deki donem parametresini okur; boşsa null döner. */
export function parsePeriodParam(value: string | string[] | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildPeriodLabel(sprintName: string | undefined, teamName: string | undefined): string {
  if (sprintName && teamName) return `${sprintName} · ${teamName}`;
  if (sprintName) return sprintName;
  if (teamName) return teamName;
  return "Değerlendirme dönemi";
}

function parseTimestamp(value: string | null | undefined): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

function toMentorTeamRaterType(value: string | null): MentorTeamRaterType | null | undefined {
  if (value === null) return null;
  if (value === "self" || value === "teammate" || value === "mentor") return value;
  return undefined;
}

export async function loadMentorTeamResults(
  periodParam: string | null,
  deps: LoadMentorTeamResultsDeps,
): Promise<ActionResult<MentorTeamResultsPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    if (periodParam !== null && !periodUuidSchema.safeParse(periodParam).success) {
      await deps.recordScopeDenied(periodParam);
      return { ok: false, message: MENTOR_TEAM_RESULTS_MESSAGES.forbidden };
    }

    const rawPeriods = mentorTeamPeriodRowsSchema.parse(await deps.listMentorTeamPeriods());
    const periodById = new Map<string, (typeof rawPeriods)[number]>();
    for (const row of rawPeriods) {
      if (!periodById.has(row.period_id)) periodById.set(row.period_id, row);
    }

    if (periodParam !== null && !periodById.has(periodParam)) {
      await deps.recordScopeDenied(periodParam);
      return { ok: false, message: MENTOR_TEAM_RESULTS_MESSAGES.forbidden };
    }

    const uniquePeriods = [...periodById.values()];
    if (uniquePeriods.length === 0) {
      return {
        ok: true,
        data: {
          periods: [],
          selectedPeriod: null,
          view: null,
        },
      };
    }

    const sprintIds = [...new Set(uniquePeriods.map((p) => p.sprint_id).filter((id): id is number => id !== null))];
    const teamIds = [...new Set(uniquePeriods.map((p) => p.team_id).filter((id): id is number => id !== null))];

    const [rawSprints, rawTeams] = await Promise.all([
      sprintIds.length > 0 ? deps.listSprints(sprintIds) : Promise.resolve([]),
      teamIds.length > 0 ? deps.listTeams(teamIds) : Promise.resolve([]),
    ]);

    const sprintsById = new Map(sprintRowsSchema.parse(rawSprints).map((s) => [s.id, s]));
    const teamsById = new Map(teamRowsSchema.parse(rawTeams).map((t) => [t.id, t]));

    const sortedPeriods = uniquePeriods
      .map((row) => {
        const sprint = row.sprint_id !== null ? sprintsById.get(row.sprint_id) : undefined;
        const team = row.team_id !== null ? teamsById.get(row.team_id) : undefined;
        return {
          id: row.period_id,
          label: buildPeriodLabel(sprint?.name, team?.name),
          publishedMs: parseTimestamp(row.published_at),
          sprintStartMs: parseTimestamp(sprint?.starts_on),
        };
      })
      .sort((a, b) => {
        if (a.publishedMs !== b.publishedMs) return b.publishedMs - a.publishedMs;
        if (a.sprintStartMs !== b.sprintStartMs) return b.sprintStartMs - a.sprintStartMs;
        return b.id.localeCompare(a.id);
      });

    const periods: MentorTeamPeriodOption[] = sortedPeriods.map(({ id, label }) => ({ id, label }));
    const selectedPeriod =
      periodParam !== null ? (periods.find((p) => p.id === periodParam) ?? null) : (periods[0] ?? null);

    if (!selectedPeriod) {
      if (periodParam !== null) await deps.recordScopeDenied(periodParam);
      return { ok: false, message: MENTOR_TEAM_RESULTS_MESSAGES.forbidden };
    }

    const parsedScores = mentorTeamScoreRowsSchema.parse(await deps.getMentorTeamScores(selectedPeriod.id));
    const scoreRows: MentorTeamScoreRow[] = [];
    for (const row of parsedScores) {
      const raterType = toMentorTeamRaterType(row.rater_type);
      if (raterType === undefined) continue;
      scoreRows.push({
        competency_id: row.competency_id,
        rater_type: raterType,
        score: row.score,
        participant_count: row.participant_count,
      });
    }

    const competencyIds = [
      ...new Set(scoreRows.map((row) => row.competency_id).filter((id): id is string => id !== null)),
    ];

    const competencyNames = new Map(
      competencyIds.length > 0
        ? competencyRowsSchema.parse(await deps.listCompetencies(competencyIds)).map((c) => [c.id, c.name])
        : [],
    );

    const view = buildMentorTeamView(scoreRows, competencyNames);

    return {
      ok: true,
      data: {
        periods,
        selectedPeriod,
        view,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MENTOR_TEAM_RESULTS_MESSAGES.loadFailed };
  }
}
