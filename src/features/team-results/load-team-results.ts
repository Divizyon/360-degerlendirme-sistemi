// Program ekibinin ekip sonuçları ekranının verisi (US 6.3.1, T6.3.1-01).
// Yalnızca kurallar; Supabase bağlantısı data.ts'dedir.
//
// Değerlendirme dönemi sprinttir: bir sprintte her ekibin ayrı bir 360 dönemi vardır. Ekranda sprint
// seçilir, o sprintin sonucu yayımlanmış ekip dönemleri gösterilir (AC1, AC2). Bir ekibin aynı sprintte
// birden çok yayımlanmış dönemi varsa yalnızca en son yayımlanan gösterilir (Tech Lead, 13 Aralık).
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { buildTeamScores, type TeamScore } from "./team-scores";

export const TEAM_RESULTS_MESSAGES = {
  loadFailed: "Ekip sonuçları yüklenemedi. Lütfen sayfayı yenileyin.",
  noPublished: "Henüz sonucu yayımlanmış bir ekip dönemi yok.",
} as const;

export type SprintOption = { id: number; name: string };

export type TeamResultsPageData = {
  /** Sonucu yayımlanmış ekip dönemi olan sprintler, yeniden eskiye. */
  sprints: SprintOption[];
  /** Seçili sprint; yayımlanmış sonuç yoksa null. */
  selectedSprint: SprintOption | null;
  teams: TeamScore[];
};

export type AuthorizeResult = { ok: true } | { ok: false; message: string };

export interface LoadTeamResultsDeps {
  /** Oturum ve izin kontrolü; reddi kendisi kaydeder (lib/auth requirePermission). */
  authorize(): Promise<AuthorizeResult>;
  /** Sonucu yayımlanmış, sprinti ve ekibi olan dönemler. */
  listPublishedPeriods(): Promise<unknown>;
  listSprints(ids: number[]): Promise<unknown>;
  listTeams(ids: number[]): Promise<unknown>;
  listPeriodResults(periodIds: string[]): Promise<unknown>;
  listParticipantResults(periodIds: string[]): Promise<unknown>;
  listCompetencies(ids: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

const periodRowsSchema = z.array(
  z.object({
    id: z.string(),
    source: z.string(),
    sprint_id: z.number().nullable(),
    team_id: z.number().nullable(),
    result_status: z.string(),
    published_at: z.string().nullable(),
  }),
);

/** Envanter dönemleri sprint değerlendirmesi değildir; ekip sonuçlarına girmez. */
const NON_SPRINT_SOURCES: ReadonlySet<string> = new Set(["baseline_inventory", "end_inventory"]);

type SprintTeamPeriod = { id: string; sprintId: number; teamId: number; published_at: string | null };

/**
 * Her sprint-ekip ikilisinden en son yayımlanan dönemi bırakır. Sıra published_at'e göredir;
 * published_at boşsa en eski sayılır, eşitlikte kimliği büyük olan seçilir (sonuç her seferinde aynı olsun).
 */
export function keepLatestPeriodPerTeam<T extends SprintTeamPeriod>(periods: readonly T[]): T[] {
  const latest = new Map<string, T>();
  for (const period of periods) {
    const key = `${period.sprintId}:${period.teamId}`;
    const current = latest.get(key);
    if (!current || isNewer(period, current)) latest.set(key, period);
  }
  return periods.filter((p) => latest.get(`${p.sprintId}:${p.teamId}`) === p);
}

function isNewer(a: SprintTeamPeriod, b: SprintTeamPeriod): boolean {
  const aTime = a.published_at === null ? Number.NEGATIVE_INFINITY : Date.parse(a.published_at);
  const bTime = b.published_at === null ? Number.NEGATIVE_INFINITY : Date.parse(b.published_at);
  if (aTime !== bTime) return aTime > bTime;
  return a.id > b.id;
}

const sprintRowsSchema = z.array(
  z.object({ id: z.number(), name: z.string(), starts_on: z.string().nullable().optional() }),
);

const teamRowsSchema = z.array(z.object({ id: z.number(), name: z.string() }));

const periodResultRowsSchema = z.array(
  z.object({ period_id: z.string(), average_score: z.coerce.number().nullable() }),
);

const participantResultRowsSchema = z.array(
  z.object({
    period_id: z.string(),
    participant_id: z.string(),
    competency_id: z.string().nullable(),
    rater_type: z.string().nullable(),
    rater_id: z.string().nullable(),
    avg_score: z.coerce.number().nullable(),
    rater_count: z.number(),
    hidden_by_threshold: z.boolean(),
  }),
);

const competencyRowsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

/** URL'deki sprint değeri: pozitif tam sayı değilse yok sayılır. */
export function parseSprintParam(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function loadTeamResults(
  sprintParam: number | null,
  deps: LoadTeamResultsDeps,
): Promise<ActionResult<TeamResultsPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    // Sorgu da süzüyor; yine de yalnızca yayımlanmış, sprinti ve ekibi olan sprint dönemleri alınır (AC1).
    const periods = keepLatestPeriodPerTeam(
      periodRowsSchema
        .parse(await deps.listPublishedPeriods())
        .filter((p) => p.result_status === "published" && !NON_SPRINT_SOURCES.has(p.source))
        .flatMap((p) => (p.sprint_id !== null && p.team_id !== null ? [{ ...p, sprintId: p.sprint_id, teamId: p.team_id }] : [])),
    );

    if (periods.length === 0) {
      return { ok: true, data: { sprints: [], selectedSprint: null, teams: [] } };
    }

    const sprintIds = [...new Set(periods.map((p) => p.sprintId))];
    const sprintRows = sprintRowsSchema.parse(await deps.listSprints(sprintIds));
    const sprintById = new Map(sprintRows.map((s) => [s.id, s]));

    // Sprintler yeniden eskiye; başlangıç tarihi yoksa kimliğe göre.
    const sprints: SprintOption[] = sprintIds
      .map((id) => ({ id, name: sprintById.get(id)?.name ?? `Sprint ${id}`, startsOn: sprintById.get(id)?.starts_on ?? "" }))
      .toSorted((a, b) => b.startsOn.localeCompare(a.startsOn) || b.id - a.id)
      .map(({ id, name }) => ({ id, name }));

    const selectedSprint = sprints.find((s) => s.id === sprintParam) ?? sprints[0];
    const selectedPeriods = periods.filter((p) => p.sprintId === selectedSprint.id);
    const periodIds = selectedPeriods.map((p) => p.id);

    const [rawTeams, rawPeriodResults, rawParticipantResults] = await Promise.all([
      deps.listTeams([...new Set(selectedPeriods.map((p) => p.teamId))]),
      deps.listPeriodResults(periodIds),
      deps.listParticipantResults(periodIds),
    ]);

    const teamNameById = new Map(teamRowsSchema.parse(rawTeams).map((t) => [t.id, t.name]));
    const periodResults = periodResultRowsSchema.parse(rawPeriodResults);
    const participantResults = participantResultRowsSchema.parse(rawParticipantResults);

    const competencyIds = [
      ...new Set(participantResults.flatMap((r) => (r.competency_id === null ? [] : [r.competency_id]))),
    ];
    const competencies =
      competencyIds.length === 0 ? [] : competencyRowsSchema.parse(await deps.listCompetencies(competencyIds));

    const teams = buildTeamScores({
      teams: selectedPeriods.map((p) => ({
        periodId: p.id,
        teamId: p.teamId,
        teamName: teamNameById.get(p.teamId) ?? `Ekip ${p.teamId}`,
      })),
      periodAverages: periodResults.map((r) => ({ periodId: r.period_id, averageScore: r.average_score })),
      participantResults: participantResults.map((r) => ({
        periodId: r.period_id,
        participantId: r.participant_id,
        competencyId: r.competency_id,
        relation: r.rater_type,
        raterId: r.rater_id,
        score: r.avg_score,
        raterCount: r.rater_count,
        hiddenByThreshold: r.hidden_by_threshold,
      })),
      competencies,
    });

    return { ok: true, data: { sprints, selectedSprint, teams } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: TEAM_RESULTS_MESSAGES.loadFailed };
  }
}
