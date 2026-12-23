// Ekip detayının (088; sprint + ekip) gerçek veri kuralları. Supabase bağlantısı yok: okumalar `deps` ile gelir
// (data.ts), model buildTeamDetailModel ile kurulur. Sıra: yetki (participant_results:read; rol de buradan gelir) →
// sonuçlar özetinin verisi (ekip kartları, dönemler, katılım, yetkinlik tabanları; sonuçlar sayfasıyla aynı okuma ve
// kurallar) → ek bölümler (ilişki puanları, kişi puanları, yorum sayısı). Ek bölümlerden biri okunamazsa o bölüm null
// olur (kart gizlenir), sayfa düşmez.
//
// ADR-0005: Direktörlük kişi bazında puan görmez. Kişi adları (ortak.users) yalnız program ekibi için okunur; diğer
// rollerde hiç okunmaz, kişiler adsızdır ve ekranda yalnız sayı ("5 / 8") kalır.
import "server-only";

import { z } from "zod";

import { resultsModeHref } from "@/features/inventory-results/results-mode";
import { averageCompetencyScores } from "@/features/team-results/competency-changes";
import type { TeamResultsPageData } from "@/features/team-results/load-team-results";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/lib/auth/roles";

import type { TeamDetailPerson } from "./insights";
import { buildTeamDetailModel, type TeamDetailModel, type TeamDetailRelationScore } from "./model";

export const TEAM_DETAIL_MESSAGES = {
  notFound: "Bu ekibin bu sprintte yayımlanmış sonucu bulunamadı.",
  loadFailed: "Ekip detayı yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

/** `notFound`: sprint ya da ekip yok veya yayımlanmış sonucu yok; sayfa 404 gösterir. */
export type TeamDetailResult =
  | { ok: true; data: TeamDetailModel }
  | { ok: false; message: string; notFound?: true };

export type TeamDetailTarget = { sprintId: number; teamId: number; iterationId: number | null };

export interface LoadTeamDetailDeps {
  /**
   * Oturum ve izin kontrolü (requirePermission participant_results:read); reddi kendisi kaydeder. İzin varsa kişinin
   * rolünü döndürür: kişi adlarının okunup okunmayacağı buna bağlıdır (canSeeNames).
   */
  authorize(): Promise<{ ok: true; role: Role } | { ok: false; message: string }>;
  /**
   * Sonuçlar sayfasının verisi (team-results getTeamResultsPageData; sayfa verir, bu feature onu içe aktarmaz): dönemler,
   * sprint + ekip kartları (teamRows).
   */
  loadOverview(scope: { iterationId: number | null; sprintId: number }): Promise<ActionResult<TeamResultsPageData>>;
  /** ortak.sprints (id, name, iteration_id): verilen dönemlerin sprintleri. */
  listIterationSprints(iterationIds: number[]): Promise<unknown>;
  /** deg360.periods (id, sprint_id): sprintlerin yayımlanmış, envanter olmayan, ekipli dönemleri (bütün ekipler). */
  listPublishedPeriods(sprintIds: number[]): Promise<unknown>;
  /** participant_results ilişki satırları (rater_type self/teammate/mentor, rater_id boş, yetkinlikli). */
  listRelationResults(periodIds: string[]): Promise<unknown>;
  /** participant_type_scores genel puan satırları (evaluation_type boş); kişi verilirse yalnız o kişiler. */
  listOverallScores(periodIds: string[], participantIds?: string[]): Promise<unknown>;
  /** ortak.users (id, name, surname). Yalnız canSeeNames(rol) doğruysa çağrılır. */
  listUsers(ids: string[]): Promise<unknown>;
  /** responses:read izni (yorumlar); yoksa yorum sayısı okunmaz. */
  canReadComments(): Promise<boolean>;
  /** deg360.get_period_comments_v3: dönemin açık uçlu cevapları (texts[]). */
  listComments(periodId: string): Promise<unknown>;
  logError?(error: unknown): void;
}

/**
 * Kişi adlarını görebilen rol: yalnız program ekibi. Direktörlük kişi bazında sonuç görmez (ADR-0005); diğer roller bu
 * sayfaya izinle gelse bile ad okunmaz.
 */
export function canSeeNames(role: Role): boolean {
  return role === "program_ekibi";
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

const mean = (values: readonly number[]) => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);

/** İlişki bazında yetkinlik puanları: her ilişkide dönem × katılımcı satırlarının ortalaması (averageCompetencyScores). */
export function relationScores(
  periodIds: readonly string[],
  rows: z.infer<typeof relationRowsSchema>,
): TeamDetailRelationScore[] {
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
 * Kişi genel puanları: ekibin gösterilen dönemlerinde puanı olan her katılımcı; birden çok değerlendirmesi (tur) varsa
 * ortalaması. Önceki puan kişinin bir önceki dönemdeki (iterasyon) genel puanıdır, hangi ekipte olduğundan bağımsız
 * (yoksa null). `names` null ise ad yoktur (direktör, ADR-0005).
 */
export function personScores(
  currentPeriodIds: readonly string[],
  previousPeriodIds: readonly string[],
  rows: z.infer<typeof overallRowsSchema>,
  names: ReadonlyMap<string, string> | null,
): TeamDetailPerson[] {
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

export async function loadTeamDetail(target: TeamDetailTarget, deps: LoadTeamDetailDeps): Promise<TeamDetailResult> {
  const notFound = { ok: false as const, message: TEAM_DETAIL_MESSAGES.notFound, notFound: true as const };
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // Ekip filtresi verilmez: sıra için sprintin bütün ekipleri gerekir.
    const page = await deps.loadOverview({ iterationId: target.iterationId, sprintId: target.sprintId });
    if (!page.ok) return { ok: false, message: page.message };
    const overview = page.data.overview ?? null;
    if (overview === null || page.data.selectedSprint?.id !== target.sprintId) return notFound;
    const row = overview.teamRows?.find((item) => item.sprintId === target.sprintId && item.teamId === target.teamId);
    if (!row) return notFound;

    const currentIndex = overview.periods.findIndex((period) => period.iterationId === overview.iterationId);
    const previousIterationId = currentIndex > 0 ? overview.periods[currentIndex - 1].iterationId : null;

    const extras = await loadExtras(row.periodIds, previousIterationId, canSeeNames(auth.role), deps);
    const model = buildTeamDetailModel({
      backHref: resultsModeHref("sprint", { iterationId: overview.iterationId }),
      overview,
      sprintId: target.sprintId,
      teamId: target.teamId,
      ...extras,
    });
    return model ? { ok: true, data: model } : notFound;
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: TEAM_DETAIL_MESSAGES.loadFailed };
  }
}

/** Okuma hatası bölümü düşürür (null), sayfayı düşürmez; hata kaydedilir. */
async function optional<T>(read: () => Promise<T>, deps: LoadTeamDetailDeps): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    deps.logError?.(error);
    return null;
  }
}

async function loadExtras(
  periodIds: readonly string[],
  previousIterationId: number | null,
  showNames: boolean,
  deps: LoadTeamDetailDeps,
): Promise<{
  relationScores: TeamDetailRelationScore[] | null;
  people: TeamDetailPerson[] | null;
  commentCount: number | null;
}> {
  if (periodIds.length === 0) return { relationScores: null, people: null, commentCount: null };
  const ids = [...periodIds];
  const [relations, people, commentCount] = await Promise.all([
    optional(async () => relationScores(ids, relationRowsSchema.parse(await deps.listRelationResults(ids))), deps),
    optional(() => loadPeople(ids, previousIterationId, showNames, deps), deps),
    optional(async () => {
      if (!(await deps.canReadComments())) return null;
      const lists = await Promise.all(ids.map((id) => deps.listComments(id)));
      return lists.reduce<number>((sum, rows) => sum + countComments(commentRowsSchema.parse(rows ?? [])), 0);
    }, deps),
  ]);
  return {
    relationScores: relations !== null && relations.length > 0 ? relations : null,
    people: people !== null && people.length > 0 ? people : null,
    commentCount,
  };
}

/**
 * Ekibin kişileri: gösterilen dönemde genel puanı olanlar; önceki puanları bir önceki dönemin (iterasyon) bütün
 * yayımlanmış sprint dönemlerinden (kişi o dönemde başka ekipte olabilir). Ad yalnız `showNames` ise okunur; ad okuması
 * hata verirse kişiler adsız kalır.
 */
async function loadPeople(
  periodIds: string[],
  previousIterationId: number | null,
  showNames: boolean,
  deps: LoadTeamDetailDeps,
): Promise<TeamDetailPerson[]> {
  const currentRows = overallRowsSchema.parse(await deps.listOverallScores(periodIds));
  const participantIds = [...new Set(currentRows.map((row) => row.participant_id))];
  if (participantIds.length === 0) return [];

  let previousPeriodIds: string[] = [];
  let previousRows: z.infer<typeof overallRowsSchema> = [];
  if (previousIterationId !== null) {
    const sprintIds = sprintRowsSchema
      .parse(await deps.listIterationSprints([previousIterationId]))
      .flatMap((sprint) => (sprint.iteration_id === previousIterationId ? [sprint.id] : []));
    if (sprintIds.length > 0) {
      const sprintSet = new Set(sprintIds);
      previousPeriodIds = periodRowsSchema
        .parse(await deps.listPublishedPeriods(sprintIds))
        .flatMap((period) => (period.sprint_id !== null && sprintSet.has(period.sprint_id) ? [period.id] : []));
    }
    if (previousPeriodIds.length > 0) {
      previousRows = overallRowsSchema.parse(await deps.listOverallScores(previousPeriodIds, participantIds));
    }
  }

  const names = showNames ? await optional(async () => userNames(await deps.listUsers(participantIds)), deps) : null;
  return personScores(periodIds, previousPeriodIds, [...currentRows, ...previousRows], names);
}

function userNames(raw: unknown): Map<string, string> {
  return new Map(
    userRowsSchema.parse(raw).flatMap((user) => {
      const name = [user.name, user.surname].filter((part) => part && part.trim() !== "").join(" ").trim();
      return name === "" ? [] : [[user.id, name] as const];
    }),
  );
}
