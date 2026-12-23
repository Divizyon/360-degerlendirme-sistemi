// Sprint detayının (088) gerçek veri kuralları. Supabase bağlantısı yok: okumalar `deps` ile gelir (data.ts), model
// buildSprintDetailModel ile kurulur. Sıra: yetki (participant_results:read) → sonuçlar özetinin verisi (sprint puanı,
// seyri, katılım, birleşik yetkinlik puanları; sonuçlar sayfasıyla aynı okuma ve kurallar) → sprintin yayımlanmış
// dönemleri → ek bölümler. Ek bölümlerden biri okunamazsa o bölüm null olur (kart gizlenir), sayfa düşmez.
import "server-only";

import { z } from "zod";

import { resultsModeHref } from "@/features/inventory-results/results-mode";
import { averageCompetencyScores } from "@/features/team-results/competency-changes";
import type { TeamResultsPageData } from "@/features/team-results/load-team-results";
import type { ActionResult } from "@/lib/action-result";

import type { SprintDetailPerson } from "./insights";
import { buildSprintDetailModel, type SprintDetailModel, type SprintDetailRelationScore } from "./model";

export const SPRINT_DETAIL_MESSAGES = {
  notFound: "Bu sprintin yayımlanmış sonucu bulunamadı.",
  loadFailed: "Sprint detayı yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export type SprintDetailResult = { ok: true; data: SprintDetailModel } | { ok: false; message: string };

export interface LoadSprintDetailDeps {
  /** Oturum ve izin kontrolü (requirePermission participant_results:read); reddi kendisi kaydeder. */
  authorize(): Promise<{ ok: true } | { ok: false; message: string }>;
  /**
   * Sonuçlar sayfasının verisi (team-results getTeamResultsPageData; sayfa verir, bu feature onu içe aktarmaz): özet
   * satırları, dönemler, yetkinlikler.
   */
  loadOverview(scope: { iterationId: number | null; sprintId: number }): Promise<ActionResult<TeamResultsPageData>>;
  /** ortak.sprints (id, name, iteration_id): verilen dönemlerin sprintleri. */
  listIterationSprints(iterationIds: number[]): Promise<unknown>;
  /** deg360.periods (id, sprint_id): sprintlerin yayımlanmış, envanter olmayan dönemleri. */
  listPublishedPeriods(sprintIds: number[]): Promise<unknown>;
  /** participant_results ilişki satırları (rater_type self/teammate/mentor, rater_id boş, yetkinlikli). */
  listRelationResults(periodIds: string[]): Promise<unknown>;
  /** participant_type_scores genel puan satırları (evaluation_type boş). */
  listOverallScores(periodIds: string[]): Promise<unknown>;
  /** ortak.users (id, name, surname). */
  listUsers(ids: string[]): Promise<unknown>;
  /** responses:read izni (yorumlar); yoksa yorum sayısı okunmaz. */
  canReadComments(): Promise<boolean>;
  /** deg360.get_period_comments_v3: dönemin açık uçlu cevapları (texts[]). */
  listComments(periodId: string): Promise<unknown>;
  logError?(error: unknown): void;
}

const sprintRowsSchema = z.array(z.object({ id: z.number(), name: z.string(), iteration_id: z.number().nullable() }));
const periodRowsSchema = z.array(z.object({ id: z.string(), sprint_id: z.number().nullable() }));
const relationRowsSchema = z.array(
  z.object({
    period_id: z.string(),
    participant_id: z.string(),
    competency_id: z.string().nullable(),
    rater_type: z.string().nullable(),
    rater_id: z.string().nullable(),
    avg_score: z.coerce.number().nullable(),
  }),
);
const overallRowsSchema = z.array(
  z.object({ period_id: z.string(), participant_id: z.string(), score: z.coerce.number().nullable() }),
);
const userRowsSchema = z.array(z.object({ id: z.string(), name: z.string().nullable(), surname: z.string().nullable() }));
const commentRowsSchema = z.array(z.object({ texts: z.array(z.string()).nullable().optional() }).passthrough());

/** Tablodaki sütun → participant_results.rater_type: öz = self, ekip = teammate (akran), yönetici = mentor. */
const RELATION_COLUMNS = { self: "self", team: "teammate", manager: "mentor" } as const;

const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");

const mean = (values: readonly number[]) => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);

/** İlişki bazında yetkinlik puanları: her ilişkide dönem × katılımcı satırlarının ortalaması (averageCompetencyScores). */
export function relationScores(
  periodIds: readonly string[],
  rows: z.infer<typeof relationRowsSchema>,
): SprintDetailRelationScore[] {
  const byRelation = Object.fromEntries(
    Object.entries(RELATION_COLUMNS).map(([column, raterType]) => [
      column,
      averageCompetencyScores(
        periodIds,
        rows.flatMap((row) =>
          row.rater_type === raterType && row.rater_id === null && row.competency_id !== null
            ? [{ periodId: row.period_id, competencyId: row.competency_id, score: row.avg_score }]
            : [],
        ),
      ),
    ]),
  ) as Record<keyof typeof RELATION_COLUMNS, Map<string, number | null>>;
  const ids = new Set(Object.values(byRelation).flatMap((map) => [...map.keys()]));
  return [...ids].map((competencyId) => ({
    competencyId,
    self: byRelation.self.get(competencyId) ?? null,
    team: byRelation.team.get(competencyId) ?? null,
    manager: byRelation.manager.get(competencyId) ?? null,
  }));
}

/**
 * Kişi genel puanları: gösterilen dönemde puanı olan her katılımcı; birden çok değerlendirmesi (tur) varsa ortalaması.
 * Önceki dönem puanı aynı adlı sprintin önceki dönemindeki puanıdır (yoksa null).
 */
export function personScores(
  currentPeriodIds: readonly string[],
  previousPeriodIds: readonly string[],
  rows: z.infer<typeof overallRowsSchema>,
  names: ReadonlyMap<string, string> | null,
): SprintDetailPerson[] {
  const collect = (periodIds: readonly string[]) => {
    const ids = new Set(periodIds);
    const scores = new Map<string, number[]>();
    for (const row of rows) {
      if (!ids.has(row.period_id) || row.score === null || !Number.isFinite(row.score)) continue;
      scores.set(row.participant_id, [...(scores.get(row.participant_id) ?? []), row.score]);
    }
    return scores;
  };
  const current = collect(currentPeriodIds);
  const previous = collect(previousPeriodIds);
  return [...current].map(([participantId, values]) => ({
    name: names?.get(participantId) ?? null,
    current: mean(values),
    previous: mean(previous.get(participantId) ?? []),
  }));
}

/** Yazılı yorum sayısı: boş olmayan açık uçlu cevaplar. */
export function countComments(rows: z.infer<typeof commentRowsSchema>): number {
  return rows.reduce((sum, row) => sum + (row.texts ?? []).filter((text) => text.trim() !== "").length, 0);
}

export async function loadSprintDetail(
  sprintId: number,
  iterationId: number | null,
  deps: LoadSprintDetailDeps,
): Promise<SprintDetailResult> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const page = await deps.loadOverview({ iterationId, sprintId });
    if (!page.ok) return { ok: false, message: page.message };
    const overview = page.data.overview ?? null;
    const selected = page.data.selectedSprint;
    if (overview === null || selected === null || selected.id !== sprintId) {
      return { ok: false, message: SPRINT_DETAIL_MESSAGES.notFound };
    }
    // Aynı dönemde aynı adlı ikinci sprint, ilkinin çizgisindedir (overview-rows.ts).
    const line =
      overview.rows.find((row) => row.iterationId === overview.iterationId && row.sprintId === sprintId) ??
      overview.rows.find((row) => row.iterationId === overview.iterationId && nameKey(row.sprintName) === nameKey(selected.name));
    if (!line) return { ok: false, message: SPRINT_DETAIL_MESSAGES.notFound };

    const currentIndex = overview.periods.findIndex((period) => period.iterationId === overview.iterationId);
    const previousIterationId = currentIndex > 0 ? overview.periods[currentIndex - 1].iterationId : null;

    const extras = await loadExtras(line.sprintName, overview.iterationId, previousIterationId, deps);
    const model = buildSprintDetailModel({
      key: String(sprintId),
      sample: false,
      backHref: resultsModeHref("sprint", { iterationId: overview.iterationId }),
      overview,
      sprintId: line.sprintId,
      ...extras,
    });
    return model ? { ok: true, data: model } : { ok: false, message: SPRINT_DETAIL_MESSAGES.notFound };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINT_DETAIL_MESSAGES.loadFailed };
  }
}

/** Okuma hatası bölümü düşürür (null), sayfayı düşürmez; hata kaydedilir. */
async function optional<T>(read: () => Promise<T>, deps: LoadSprintDetailDeps): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    deps.logError?.(error);
    return null;
  }
}

async function loadExtras(
  sprintName: string,
  iterationId: number,
  previousIterationId: number | null,
  deps: LoadSprintDetailDeps,
): Promise<{
  relationScores: SprintDetailRelationScore[] | null;
  people: SprintDetailPerson[] | null;
  commentCount: number | null;
}> {
  const empty = { relationScores: null, people: null, commentCount: null };
  const periods = await optional(async () => {
    const iterationIds = previousIterationId === null ? [iterationId] : [iterationId, previousIterationId];
    const sprints = sprintRowsSchema
      .parse(await deps.listIterationSprints(iterationIds))
      .filter((sprint) => sprint.iteration_id !== null && nameKey(sprint.name) === nameKey(sprintName));
    if (sprints.length === 0) return { current: [], previous: [] };
    const iterationOf = new Map(sprints.map((sprint) => [sprint.id, sprint.iteration_id]));
    const rows = periodRowsSchema.parse(await deps.listPublishedPeriods(sprints.map((sprint) => sprint.id)));
    const of = (id: number | null) =>
      rows.flatMap((row) => (row.sprint_id !== null && id !== null && iterationOf.get(row.sprint_id) === id ? [row.id] : []));
    return { current: of(iterationId), previous: of(previousIterationId) };
  }, deps);
  if (periods === null || periods.current.length === 0) return empty;

  const [relations, people, commentCount] = await Promise.all([
    optional(async () => relationScores(periods.current, relationRowsSchema.parse(await deps.listRelationResults(periods.current))), deps),
    optional(async () => {
      const rows = overallRowsSchema.parse(await deps.listOverallScores([...periods.current, ...periods.previous]));
      const ids = [...new Set(rows.map((row) => row.participant_id))];
      const names = ids.length === 0 ? new Map<string, string>() : await optional(async () => userNames(await deps.listUsers(ids)), deps);
      return personScores(periods.current, periods.previous, rows, names);
    }, deps),
    optional(async () => {
      if (!(await deps.canReadComments())) return null;
      const lists = await Promise.all(periods.current.map((id) => deps.listComments(id)));
      return lists.reduce<number>((sum, rows) => sum + countComments(commentRowsSchema.parse(rows ?? [])), 0);
    }, deps),
  ]);
  return {
    relationScores: relations !== null && relations.length > 0 ? relations : null,
    people: people !== null && people.length > 0 ? people : null,
    commentCount,
  };
}

function userNames(raw: unknown): Map<string, string> {
  return new Map(
    userRowsSchema.parse(raw).flatMap((user) => {
      const name = [user.name, user.surname].filter((part) => part && part.trim() !== "").join(" ").trim();
      return name === "" ? [] : [[user.id, name] as const];
    }),
  );
}
