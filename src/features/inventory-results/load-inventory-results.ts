// Sonuçlar → "Envanter sonuçları" verisini yükler (saf; Supabase bağlantısı data.ts'de).
// GİZLİLİK: kişi listesi (ad, kişi bazında değer) yalnız program ekibine kurulur; direktör yalnız program ve ekip
// ortalamalarını görür (Kişiler sekmesiyle aynı kural). Direktör için kullanıcı adları hiç okunmaz.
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
  loadFailed: "Envanter sonuçları yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export type InventoryAudience = "program" | "director";

export type InventoryResultsData = {
  audience: InventoryAudience;
  iterations: { id: number; name: string }[];
  /** Envanter satırı yoksa null. */
  selectedIterationId: number | null;
  inventory: ProgramInventory | null;
};

const sprintPeriodRowsSchema = z.array(
  z.object({ id: z.string(), sprint_id: z.number().nullable(), starts_at: z.string() }),
);
const participantRowsSchema = z.array(z.object({ period_id: z.string(), participant_id: z.string() }));

export interface LoadInventoryResultsDeps {
  /** requireRole(["program_ekibi", "direktor"]); reddi kendisi kaydeder. Rol, kişi listesini belirler. */
  authorize(): Promise<{ ok: true; role: string } | { ok: false; message: string }>;
  /** get_inventory_section_progress(): rolün görebildiği bütün kapalı envanter satırları. */
  listSectionProgress(): Promise<unknown>;
  listIterations(ids: number[]): Promise<unknown>;
  listTeams(ids: number[]): Promise<unknown>;
  listUsers(ids: string[]): Promise<unknown>;
  /** İterasyonun yayımlanmış sprint dönemleri (id, sprint_id, starts_at). */
  listPublishedSprintPeriods(iterationId: number): Promise<unknown>;
  listPeriodParticipants(periodIds: string[], participantIds: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

export async function loadInventoryResults(
  iterationParam: number | null,
  deps: LoadInventoryResultsDeps,
): Promise<ActionResult<InventoryResultsData>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  const audience: InventoryAudience = auth.role === "program_ekibi" ? "program" : "director";

  try {
    const rows = sectionProgressRowsSchema.parse((await deps.listSectionProgress()) ?? []);
    const iterationIds = listInventoryIterations(rows);
    if (iterationIds.length === 0) {
      return { ok: true, data: { audience, iterations: [], selectedIterationId: null, inventory: null } };
    }
    const selectedIterationId =
      iterationParam !== null && iterationIds.includes(iterationParam) ? iterationParam : iterationIds[0];
    const selectedRows = rows.filter((row) => row.iteration_id === selectedIterationId);
    const teamIds = [...new Set(selectedRows.flatMap((row) => (row.team_id === null ? [] : [row.team_id])))];
    const participantIds = [...new Set(selectedRows.map((row) => row.participant_id))];
    const includePeople = audience === "program";

    const [iterationRows, teamRows, userRows, sprintPeriodRows] = await Promise.all([
      deps.listIterations(iterationIds),
      teamIds.length > 0 ? deps.listTeams(teamIds) : [],
      includePeople && participantIds.length > 0 ? deps.listUsers(participantIds) : [],
      includePeople ? deps.listPublishedSprintPeriods(selectedIterationId) : [],
    ]);
    const iterationNames = new Map(namedRowsSchema.parse(iterationRows ?? []).map((row) => [row.id, row.name]));
    const sprintPeriods = sprintPeriodRowsSchema.parse(sprintPeriodRows ?? []);
    const participants =
      includePeople && sprintPeriods.length > 0 && participantIds.length > 0
        ? participantRowsSchema.parse(
            (await deps.listPeriodParticipants(
              sprintPeriods.map((period) => period.id),
              participantIds,
            )) ?? [],
          )
        : [];

    const inventory = buildProgramInventory({
      iterationId: selectedIterationId,
      rows,
      includePeople,
      names: {
        users: new Map(
          userRowsSchema.parse(userRows ?? []).map((user) => [user.id, `${user.name} ${user.surname}`.trim()]),
        ),
        teams: new Map(namedRowsSchema.parse(teamRows ?? []).map((team) => [team.id, team.name])),
      },
      personSprints: latestSprintByPerson(sprintPeriods, participants),
    });

    return {
      ok: true,
      data: {
        audience,
        iterations: iterationIds.map((id) => ({ id, name: iterationNames.get(id) ?? `İterasyon ${id}` })),
        selectedIterationId,
        inventory,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: INVENTORY_RESULTS_MESSAGES.loadFailed };
  }
}
