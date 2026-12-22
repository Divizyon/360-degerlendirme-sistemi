// "Envanter testi oluştur" (047): /donemler/yeni?tur=envanter, three steps
// (Sorular · Katılımcılar · Özet). Pure rules only; the database comes in
// through `deps` (inventory-create-data.ts).
//
// Saving is honest about the schema: an inventory period belongs to one sprint
// and one squad (createPeriodFormSchema), so "Taslak kaydet" creates one draft
// per squad that has a selected participant, tied to the iteration's first
// sprint (baseline) or last sprint (end). The person selection itself is not
// stored: an inventory's assignments are opened by the answer import.

import type { ActionResult } from "@/lib/action-result";

import type { CreatePeriodResult } from "./create-period";
import { pickSelectedIteration, type IterationRow } from "./load-period-list";
import type { PeriodAuthorization } from "./period-access";
import { periodListHref, type SearchParams } from "./period-list-filters";
import type { InventorySource, PeriodFormInput } from "./schemas";
import { sprintDisplayName, sprintOrdinals } from "./sprint-ordinal";
import {
  defaultScheduleForSprints,
  formatScheduleRange,
  isScheduleValid,
  scheduleToPeriodDateTimes,
  validateSchedule,
  type SprintWizardScheduleErrors,
} from "./sprint-wizard-schedule";

export const INVENTORY_CREATE_TITLE = "Envanter testi oluştur";

/** True for `/donemler/yeni?tur=envanter`. */
export function isInventoryCreateRequest(params: SearchParams): boolean {
  const tur = Array.isArray(params.tur) ? params.tur[0] : params.tur;
  return tur === "envanter";
}

// ---------------------------------------------------------------------------
// Steps

export const INVENTORY_CREATE_STEPS = [
  { id: "questions", label: "Sorular", title: "Envanter soruları" },
  { id: "participants", label: "Katılımcılar", title: "Atanacak katılımcılar" },
  { id: "review", label: "Özet", title: "Özet" },
] as const;

export type InventoryCreateStepId = (typeof INVENTORY_CREATE_STEPS)[number]["id"];
export const LAST_INVENTORY_STEP = INVENTORY_CREATE_STEPS.length - 1;

export const INVENTORY_SOURCES = ["baseline_inventory", "end_inventory"] as const satisfies readonly InventorySource[];

export const INVENTORY_SOURCE_LABELS: Record<InventorySource, string> = {
  baseline_inventory: "Başlangıç envanteri",
  end_inventory: "Bitiş envanteri",
};

// ---------------------------------------------------------------------------
// Data

export type InventoryPerson = { id: string; name: string };
export type InventorySquad = { id: number; name: string; members: InventoryPerson[] };
export type InventorySprint = { id: number; label: string; startsOn: string | null; endsOn: string | null };

export type InventoryCreateData = {
  iteration: { id: number; name: string } | null;
  /** By sprint number. */
  sprints: InventorySprint[];
  /** By name; a person in two squads is listed under the first one only. */
  squads: InventorySquad[];
  /** Inventory kinds the iteration already has (any status). */
  existingSources: InventorySource[];
};

export type InventoryCreateState = {
  stepIndex: number;
  selectedIds: string[];
  source: InventorySource | null;
  startsOn: string;
  endsOn: string;
};

/** Everyone selected; the first kind the iteration does not have yet; default dates for it. */
export function initialInventoryState(data: InventoryCreateData): InventoryCreateState {
  const source = availableSources(data)[0] ?? null;
  const schedule = defaultInventorySchedule(source, data.sprints);
  return { stepIndex: 0, selectedIds: allParticipantIds(data), source, ...schedule };
}

export function allParticipantIds(data: InventoryCreateData): string[] {
  return data.squads.flatMap((squad) => squad.members.map((member) => member.id));
}

export function availableSources(data: InventoryCreateData): InventorySource[] {
  return INVENTORY_SOURCES.filter((source) => !data.existingSources.includes(source));
}

/** Baseline → the iteration's first sprint; end → its last one. */
export function targetSprint(source: InventorySource | null, sprints: readonly InventorySprint[]): InventorySprint | null {
  if (source === null) return null;
  return (source === "baseline_inventory" ? sprints[0] : sprints.at(-1)) ?? null;
}

/** Same rule as the sprint wizard: opens on the sprint's last day, closes 3 days later. */
export function defaultInventorySchedule(
  source: InventorySource | null,
  sprints: readonly InventorySprint[],
): { startsOn: string; endsOn: string } {
  const sprint = targetSprint(source, sprints);
  const schedule = defaultScheduleForSprints(sprint ? [sprint] : []);
  return { startsOn: schedule.startsOn, endsOn: schedule.endsOn };
}

/** "Tümünü seç" when anyone is unselected, otherwise "Tümünü kaldır". */
export function toggleAllSelection(data: InventoryCreateData, selectedIds: readonly string[]): string[] {
  const all = allParticipantIds(data);
  return all.every((id) => selectedIds.includes(id)) ? [] : all;
}

export function toggleParticipant(selectedIds: readonly string[], id: string): string[] {
  return selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id];
}

/** "46 / 46 katılımcı". */
export function selectionCountText(selected: number, total: number): string {
  return `${selected} / ${total} katılımcı`;
}

export type SquadShare = { squadId: number; name: string; count: number };

/** Selected participants per squad; squads with nobody selected are left out. */
export function squadDistribution(data: InventoryCreateData, selectedIds: readonly string[]): SquadShare[] {
  const selected = new Set(selectedIds);
  return data.squads
    .map((squad) => ({
      squadId: squad.id,
      name: squad.name,
      count: squad.members.filter((member) => selected.has(member.id)).length,
    }))
    .filter((share) => share.count > 0);
}

export function selectedCount(data: InventoryCreateData, selectedIds: readonly string[]): number {
  const known = new Set(allParticipantIds(data));
  return new Set(selectedIds.filter((id) => known.has(id))).size;
}

// ---------------------------------------------------------------------------
// Step changes

/** Why "İleri" is off on the step, or null. */
export function advanceBlocker(
  stepId: InventoryCreateStepId,
  input: { questionCount: number; selected: number; source: InventorySource | null; available: number },
): string | null {
  if (stepId === "questions") {
    return input.questionCount > 0 ? null : "Önce envanter soruları tanımlanmalı.";
  }
  if (stepId === "participants") {
    if (input.selected === 0) return "En az bir katılımcı seçin.";
    // With both kinds already in the iteration the summary is still shown, as a preview.
    if (input.source === null && input.available > 0) return "Envanter türünü seçin.";
    return null;
  }
  return null;
}

export function nextStepIndex(
  index: number,
  input: Parameters<typeof advanceBlocker>[1],
): number {
  const step = INVENTORY_CREATE_STEPS[clampInventoryStep(index)];
  if (advanceBlocker(step.id, input) !== null) return clampInventoryStep(index);
  return clampInventoryStep(index + 1);
}

export function previousStepIndex(index: number): number {
  return clampInventoryStep(index - 1);
}

export function clampInventoryStep(index: number): number {
  return Math.min(Math.max(index, 0), LAST_INVENTORY_STEP);
}

// ---------------------------------------------------------------------------
// Summary and saving

export type InventorySummaryRow = { label: string; value: string };

export function inventorySummary(
  data: InventoryCreateData,
  state: Pick<InventoryCreateState, "selectedIds" | "source" | "startsOn" | "endsOn">,
  questionCount: number,
): InventorySummaryRow[] {
  const participants = selectedCount(data, state.selectedIds);
  const distribution = squadDistribution(data, state.selectedIds);
  return [
    { label: "Tür", value: sourceSummary(data, state.source) },
    { label: "Soru sayısı", value: `${questionCount} soru` },
    { label: "Katılımcı", value: `${participants} kişi` },
    { label: "Toplam atama", value: `${participants} atama (her katılımcı kendini)` },
    { label: "Toplam yanıt", value: `${participants * questionCount} yanıt (${participants} × ${questionCount})` },
    {
      label: "Squad dağılımı",
      value: distribution.length === 0 ? "—" : distribution.map((share) => `${share.name}: ${share.count} kişi`).join(" · "),
    },
    { label: "Süre", value: formatScheduleRange(state) || "Seçilmedi" },
  ];
}

/** The "Tür" row: the chosen kind, or why none can be chosen. */
export function sourceSummary(data: InventoryCreateData, source: InventorySource | null): string {
  if (source !== null) return INVENTORY_SOURCE_LABELS[source];
  return availableSources(data).length === 0 ? "Başlangıç ve bitiş envanteri zaten var" : "Seçilmedi";
}

export const SCOPE_NOTE =
  "Kişi seçimi kaydedilmez: envanterin atamaları cevap aktarımıyla açılır, kapsam aktarılan dosyadan gelir.";
export const SEND_HINT = "Envanter dönemi cevaplar aktarılınca dönem sayfasından başlatılır.";

export type InventorySaveability =
  | { ok: true; sprint: InventorySprint; plan: InventoryDraftPlan[] }
  | { ok: false; reason: string };

export type InventoryDraftPlan = { squadId: number; squadName: string; input: PeriodFormInput };

export function inventorySaveability(
  data: InventoryCreateData,
  state: Pick<InventoryCreateState, "selectedIds" | "source" | "startsOn" | "endsOn">,
  questionCount: number,
  now: Date = new Date(),
): InventorySaveability {
  if (questionCount === 0) return { ok: false, reason: "Envanter soruları tanımlanmadan kaydedilemez." };
  if (state.source === null) {
    return availableSources(data).length === 0
      ? { ok: false, reason: "Bu dönemde başlangıç ve bitiş envanteri zaten var." }
      : { ok: false, reason: "Envanter türünü seçin." };
  }
  if (data.existingSources.includes(state.source)) {
    return { ok: false, reason: `${INVENTORY_SOURCE_LABELS[state.source]} bu dönemde zaten var.` };
  }
  const distribution = squadDistribution(data, state.selectedIds);
  if (distribution.length === 0) return { ok: false, reason: "En az bir katılımcı seçin." };
  const sprint = targetSprint(state.source, data.sprints);
  if (sprint === null) return { ok: false, reason: "Dönemde sprint yok; envanter dönemi bir sprinte bağlanır." };
  const errors = scheduleErrors(state, now);
  if (!isScheduleValid(errors)) return { ok: false, reason: errors.startsOn ?? errors.endsOn ?? "Süreyi kontrol edin." };

  const dates = scheduleToPeriodDateTimes(state);
  return {
    ok: true,
    sprint,
    plan: distribution.map((share) => ({
      squadId: share.squadId,
      squadName: share.name,
      input: {
        source: state.source as InventorySource,
        sprintId: String(sprint.id),
        teamId: String(share.squadId),
        startsAt: dates.startsAt,
        endsAt: dates.endsAt,
      },
    })),
  };
}

export function scheduleErrors(
  state: Pick<InventoryCreateState, "startsOn" | "endsOn">,
  now: Date = new Date(),
): SprintWizardScheduleErrors {
  return validateSchedule(state, now);
}

export type InventorySaveOutcome = {
  created: { squadName: string; periodId: string }[];
  /** "Squad: message" lines, the existing period's id when there is one. */
  problems: { squadName: string; message: string; periodId?: string }[];
};

/** One createPeriodAction call per squad, one by one; each keeps its own checks. */
export async function saveInventoryDrafts(
  plan: readonly InventoryDraftPlan[],
  createPeriod: (input: PeriodFormInput) => Promise<CreatePeriodResult>,
): Promise<InventorySaveOutcome> {
  const outcome: InventorySaveOutcome = { created: [], problems: [] };
  for (const item of plan) {
    const result = await createPeriod(item.input);
    if (result.ok) {
      outcome.created.push({ squadName: item.squadName, periodId: result.data.id });
      continue;
    }
    const fieldMessage = "fieldErrors" in result && result.fieldErrors ? Object.values(result.fieldErrors).flat()[0] : undefined;
    outcome.problems.push({
      squadName: item.squadName,
      message: fieldMessage ?? result.message,
      periodId: "existingPeriodId" in result ? result.existingPeriodId : undefined,
    });
  }
  return outcome;
}

/** Back link: "← Güz 2026 Dönemi" → its period list. */
export function inventoryBackLink(iteration: { id: number; name: string } | null): { href: string; label: string } {
  if (iteration === null) return { href: periodListHref({}), label: "Değerlendirme dönemleri" };
  return {
    href: periodListHref({ iterationId: iteration.id }),
    label: iteration.name.trim() || "Değerlendirme dönemleri",
  };
}

// ---------------------------------------------------------------------------
// Loading

export type InventorySprintRow = { id: number; name: string; startsOn: string | null; endsOn: string | null };
export type InventoryMemberRow = { squadId: number; userId: string };
export type InventoryUserRow = { id: string; name: string; surname: string };

export interface LoadInventoryCreateDeps {
  /** Session and the program team role. */
  authorize(): Promise<PeriodAuthorization>;
  listIterations(): Promise<IterationRow[]>;
  listSprints(iterationId: number): Promise<InventorySprintRow[]>;
  /** Squad ids of the sprints' system periods. */
  listSprintSquadIds(sprintIds: readonly number[]): Promise<number[]>;
  listSquads(squadIds: readonly number[]): Promise<{ id: number; name: string }[]>;
  /** Active `uye` members (left_on empty). */
  listSquadMembers(squadIds: readonly number[]): Promise<InventoryMemberRow[]>;
  /** Active users only. */
  listUsers(ids: readonly string[]): Promise<InventoryUserRow[]>;
  /** Inventory sources of the iteration's periods. */
  listInventorySources(iterationId: number): Promise<string[]>;
  logError?(error: unknown): void;
}

export const INVENTORY_CREATE_MESSAGES = {
  unexpected: "Envanter bilgileri yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export async function loadInventoryCreate(
  deps: LoadInventoryCreateDeps,
  requestedIterationId: number | undefined,
  now: Date = new Date(),
): Promise<ActionResult<InventoryCreateData>> {
  try {
    // 1. Permission before any data.
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const iteration = pickSelectedIteration(await deps.listIterations(), requestedIterationId, now);
    if (iteration === null) return { ok: true, data: { iteration: null, sprints: [], squads: [], existingSources: [] } };

    const sprintRows = await deps.listSprints(iteration.id);
    const [squadIds, sources] = await Promise.all([
      deps.listSprintSquadIds(sprintRows.map((row) => row.id)),
      deps.listInventorySources(iteration.id),
    ]);
    const uniqueSquadIds = [...new Set(squadIds)];
    const [squadRows, memberRows] = await Promise.all([
      deps.listSquads(uniqueSquadIds),
      deps.listSquadMembers(uniqueSquadIds),
    ]);
    const userRows = await deps.listUsers([...new Set(memberRows.map((row) => row.userId))]);

    return {
      ok: true,
      data: buildInventoryCreateData({ iteration, sprintRows, squadRows, memberRows, userRows, sources }),
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: INVENTORY_CREATE_MESSAGES.unexpected };
  }
}

export function buildInventoryCreateData(input: {
  iteration: Pick<IterationRow, "id" | "name">;
  sprintRows: readonly InventorySprintRow[];
  squadRows: readonly { id: number; name: string }[];
  memberRows: readonly InventoryMemberRow[];
  userRows: readonly InventoryUserRow[];
  sources: readonly string[];
}): InventoryCreateData {
  const names = new Map(input.userRows.map((row) => [row.id, `${row.name} ${row.surname}`.trim() || "—"]));
  const listed = new Set<string>();
  const squads = [...input.squadRows]
    .sort((a, b) => a.name.localeCompare(b.name, "tr"))
    .map((squad) => {
      const members: InventoryPerson[] = [];
      for (const row of input.memberRows) {
        // Inactive people (no user row) are left out; a person is listed once.
        if (row.squadId !== squad.id || listed.has(row.userId)) continue;
        const name = names.get(row.userId);
        if (name === undefined) continue;
        listed.add(row.userId);
        members.push({ id: row.userId, name });
      }
      members.sort((a, b) => a.name.localeCompare(b.name, "tr"));
      return { id: squad.id, name: squad.name, members };
    });

  const ordinals = sprintOrdinals(input.sprintRows);
  const sprints = [...input.sprintRows]
    .sort((a, b) => (ordinals.get(a.id) ?? 0) - (ordinals.get(b.id) ?? 0))
    .map((row) => ({
      id: row.id,
      label: sprintDisplayName(ordinals.get(row.id) ?? null, row.name),
      startsOn: row.startsOn,
      endsOn: row.endsOn,
    }));

  return {
    iteration: { id: input.iteration.id, name: input.iteration.name },
    sprints,
    squads,
    existingSources: INVENTORY_SOURCES.filter((source) => input.sources.includes(source)),
  };
}
