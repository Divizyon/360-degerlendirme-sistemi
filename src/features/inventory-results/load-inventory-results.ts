// Sonuçlar → "Envanter sonuçları" verisini yükler (saf; Supabase bağlantısı data.ts'de).
// Kapsam üst bardaki sprint seçiciden gelir (Efe, 22 Aralık 2026): bir sprint seçiliyse o sprintin iterasyonu ve
// yayımlanmış dönemlerinin ekipleri; seçili değilse "Tüm sprintler · program geneli" (iterasyonun bütün ekipleri).
// GİZLİLİK: kişi listesi (ad, kişi bazında değer) yalnız program ekibine kurulur; direktör yalnız program ve ekip
// ortalamalarını görür (Kişiler sekmesiyle aynı kural). Direktör için kullanıcı adları ve katılımcılar hiç okunmaz.
import { namedRowsSchema, sectionProgressRowsSchema, userRowsSchema } from "@/features/mentor-inventory-progress/schemas";
import type { ActionResult } from "@/lib/action-result";
import { z } from "zod";

import {
  buildProgramInventory,
  latestSprintByPerson,
  listInventoryIterations,
  type ProgramInventory,
} from "./program-inventory";

export const INVENTORY_RESULTS_MESSAGES = {
  empty: "Envanter sonucu yok",
  emptyDescription: "Kapanmış bir başlangıç ya da bitiş envanteri olduğunda sonuçlar burada görünür.",
  emptySprintDescription: "Bu sprintin ekibinde bu iterasyon için kapanmış bir envanter yok.",
  loadFailed: "Envanter sonuçları yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export type InventoryAudience = "program" | "director";

/** Sonucu yayımlanmış (envanter dışı) dönemi olan sprint; yeniden eskiye sıralanır. */
export type ResultSprint = {
  id: number;
  name: string;
  /** Başlangıç tarihi, ör. "3 Ara" (sprint görünümündeki seçiciyle aynı). */
  dateLabel?: string;
  iterationId: number | null;
  teamIds: number[];
};

export type InventoryResultsData = {
  audience: InventoryAudience;
  sprints: ResultSprint[];
  /** null: "Tüm sprintler · program geneli". */
  selectedSprint: ResultSprint | null;
  /** Gösterilen iterasyon; envanter satırı yoksa null. */
  iterationId: number | null;
  iterationName: string;
  /** Kartlardaki kapsam metni: "Divizyon Günlüğü · 3 Ara" ya da "Program geneli · 2026 Güz Dönemi". */
  scopeLabel: string;
  inventory: ProgramInventory | null;
};

const resultPeriodRowsSchema = z.array(
  z.object({ id: z.string(), sprint_id: z.number().nullable(), team_id: z.number().nullable(), starts_at: z.string() }),
);
const sprintRowsSchema = z.array(
  z.object({ id: z.number(), name: z.string(), starts_on: z.string().nullable(), iteration_id: z.number().nullable() }),
);
const participantRowsSchema = z.array(z.object({ period_id: z.string(), participant_id: z.string() }));

export type ResultPeriodRow = z.infer<typeof resultPeriodRowsSchema>[number];
export type SprintRow = z.infer<typeof sprintRowsSchema>[number];

const SPRINT_DATE_FORMAT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });

function dateLabelOf(startsOn: string | null): string | undefined {
  if (!startsOn) return undefined;
  const date = new Date(`${startsOn}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? undefined : SPRINT_DATE_FORMAT.format(date);
}

/** Yayımlanmış dönemlerden sprint listesi (yeniden eskiye; tarih yoksa kimliğe göre) ve sprint başına ekipler. */
export function buildResultSprints(periods: readonly ResultPeriodRow[], sprintRows: readonly SprintRow[]): ResultSprint[] {
  const byId = new Map(sprintRows.map((row) => [row.id, row]));
  const teams = new Map<number, Set<number>>();
  for (const period of periods) {
    if (period.sprint_id === null) continue;
    const set = teams.get(period.sprint_id) ?? new Set<number>();
    if (period.team_id !== null) set.add(period.team_id);
    teams.set(period.sprint_id, set);
  }
  return [...teams.entries()]
    .map(([id, teamIds]) => ({ id, row: byId.get(id), teamIds: [...teamIds].sort((a, b) => a - b) }))
    .sort((a, b) => (b.row?.starts_on ?? "").localeCompare(a.row?.starts_on ?? "") || b.id - a.id)
    .map(({ id, row, teamIds }): ResultSprint => {
      const dateLabel = dateLabelOf(row?.starts_on ?? null);
      const base = { id, name: row?.name ?? `Sprint ${id}`, iterationId: row?.iteration_id ?? null, teamIds };
      return dateLabel ? { ...base, dateLabel } : base;
    });
}

export function sprintLabel(sprint: Pick<ResultSprint, "name" | "dateLabel">): string {
  return sprint.dateLabel ? `${sprint.name} · ${sprint.dateLabel}` : sprint.name;
}

export interface LoadInventoryResultsDeps {
  /** requireRole(["program_ekibi", "direktor"]); reddi kendisi kaydeder. Rol, kişi listesini belirler. */
  authorize(): Promise<{ ok: true; role: string } | { ok: false; message: string }>;
  /** get_inventory_section_progress(): rolün görebildiği bütün kapalı envanter satırları. */
  listSectionProgress(): Promise<unknown>;
  /** Sonucu yayımlanmış, sprinti ve ekibi olan (envanter dışı) dönemler: id, sprint_id, team_id, starts_at. */
  listResultPeriods(): Promise<unknown>;
  listSprints(ids: number[]): Promise<unknown>;
  listIterations(ids: number[]): Promise<unknown>;
  listTeams(ids: number[]): Promise<unknown>;
  listUsers(ids: string[]): Promise<unknown>;
  listPeriodParticipants(periodIds: string[], participantIds: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

/** Üst barın sprint listesi (kişi ayrıntısında da kullanılır). */
export async function loadResultSprints(
  deps: Pick<LoadInventoryResultsDeps, "listResultPeriods" | "listSprints">,
): Promise<{ periods: ResultPeriodRow[]; sprints: ResultSprint[] }> {
  const periods = resultPeriodRowsSchema
    .parse((await deps.listResultPeriods()) ?? [])
    .filter((period) => period.sprint_id !== null && period.team_id !== null);
  const sprintIds = [...new Set(periods.map((period) => period.sprint_id as number))];
  const sprintRows = sprintRowsSchema.parse(sprintIds.length > 0 ? ((await deps.listSprints(sprintIds)) ?? []) : []);
  return { periods, sprints: buildResultSprints(periods, sprintRows) };
}

export async function loadInventoryResults(
  input: { sprintId: number | null; iterationId: number | null },
  deps: LoadInventoryResultsDeps,
): Promise<ActionResult<InventoryResultsData>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  const audience: InventoryAudience = auth.role === "program_ekibi" ? "program" : "director";

  try {
    const [progressRows, sprintData] = await Promise.all([deps.listSectionProgress(), loadResultSprints(deps)]);
    const rows = sectionProgressRowsSchema.parse(progressRows ?? []);
    const { periods, sprints } = sprintData;
    const selectedSprint = sprints.find((sprint) => sprint.id === input.sprintId) ?? null;

    // İterasyon: seçili sprintinki; yoksa ?iterasyon=, yoksa en yeni sprintin iterasyonu, yoksa en yeni envanter iterasyonu.
    const rowIterations = listInventoryIterations(rows);
    const latestSprintIteration = sprints.find((sprint) => sprint.iterationId !== null && rowIterations.includes(sprint.iterationId))
      ?.iterationId;
    const iterationId =
      selectedSprint?.iterationId ??
      (input.iterationId !== null && rowIterations.includes(input.iterationId) ? input.iterationId : null) ??
      latestSprintIteration ??
      rowIterations[0] ??
      null;

    const teamFilter = selectedSprint ? new Set(selectedSprint.teamIds) : null;
    const scopedRows = rows.filter(
      (row) => row.iteration_id === iterationId && (teamFilter === null || (row.team_id !== null && teamFilter.has(row.team_id))),
    );
    const teamIds = [...new Set(scopedRows.flatMap((row) => (row.team_id === null ? [] : [row.team_id])))];
    const participantIds = [...new Set(scopedRows.map((row) => row.participant_id))];
    const includePeople = audience === "program";

    // Kişi sayfası bağlantısı için: iterasyonun yayımlanmış sprint dönemleri ve katılımcıları (yalnız program ekibi).
    const iterationSprintIds = new Set(sprints.filter((sprint) => sprint.iterationId === iterationId).map((sprint) => sprint.id));
    const iterationPeriods = periods.filter((period) => period.sprint_id !== null && iterationSprintIds.has(period.sprint_id));

    const [iterationRows, teamRows, userRows, participantRows] = await Promise.all([
      iterationId !== null ? deps.listIterations([iterationId]) : [],
      teamIds.length > 0 ? deps.listTeams(teamIds) : [],
      includePeople && participantIds.length > 0 ? deps.listUsers(participantIds) : [],
      includePeople && iterationPeriods.length > 0 && participantIds.length > 0
        ? deps.listPeriodParticipants(
            iterationPeriods.map((period) => period.id),
            participantIds,
          )
        : [],
    ]);
    const iterationName =
      namedRowsSchema.parse(iterationRows ?? []).find((row) => row.id === iterationId)?.name ??
      (iterationId !== null ? `İterasyon ${iterationId}` : "");

    const inventory =
      iterationId === null
        ? null
        : buildProgramInventory({
            iterationId,
            rows: scopedRows,
            includePeople,
            names: {
              users: new Map(
                userRowsSchema.parse(userRows ?? []).map((user) => [user.id, `${user.name} ${user.surname}`.trim()]),
              ),
              teams: new Map(namedRowsSchema.parse(teamRows ?? []).map((team) => [team.id, team.name])),
            },
            personSprints: latestSprintByPerson(
              iterationPeriods,
              participantRowsSchema.parse(participantRows ?? []),
              selectedSprint?.id ?? null,
            ),
          });

    return {
      ok: true,
      data: {
        audience,
        sprints,
        selectedSprint,
        iterationId,
        iterationName,
        scopeLabel: selectedSprint ? sprintLabel(selectedSprint) : `Program geneli${iterationName ? ` · ${iterationName}` : ""}`,
        inventory,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: INVENTORY_RESULTS_MESSAGES.loadFailed };
  }
}
